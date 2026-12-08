from datetime import date, datetime, time
from functools import wraps 
import json
from pathlib import PurePosixPath
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.contrib.auth.password_validation import validate_password
from django.core.validators import validate_email
from django.db.models.deletion import ProtectedError
from django.http import HttpResponse, JsonResponse
from django.urls import reverse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import ensure_csrf_cookie
from .models import (
    Attendance,
    Assignment,
    AssignmentSubmission,
    ClassSchedule,
    Course,
    Department,
    Enrollment,
    Notice,
    Result,
    Student,
    Teacher,
    UserProfile,
)
from .assignment_file_utils import assignment_file_download_response
from django.db import IntegrityError, transaction
from django.db.models import Count, Prefetch, Q
from django.utils import timezone
from django.utils.dateparse import parse_time
from .teacher_views import (
    approved_teacher_required,
    assigned_courses,
    grade_for_percentage,
    serialize_result,
)

def login_required_api(view_func):
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse(
                {"error": "Please login first"},
                status=401
            )
        return view_func(request, *args, **kwargs)
    return wrapper


def _approved_student_for_request(request):
    if not request.user.is_authenticated:
        return None, JsonResponse({"error": "Please login first"}, status=401)

    if not request.user.is_active:
        return None, JsonResponse({"error": "Inactive user account"}, status=403)

    try:
        profile = request.user.userprofile
    except UserProfile.DoesNotExist:
        return None, JsonResponse({"error": "User profile not found"}, status=403)

    if profile.role != "student":
        return None, JsonResponse({"error": "Approved student access required"}, status=403)

    if profile.status != "approved":
        return None, JsonResponse({"error": "Student account is not approved"}, status=403)

    if profile.student is None:
        return None, JsonResponse({"error": "Student profile not found"}, status=403)

    return profile.student, None


def approved_student_required(view_func):
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        student, error = _approved_student_for_request(request)
        if error:
            return error

        request.student = student
        return view_func(request, *args, **kwargs)

    return wrapper


def _serialize_student(student):
    return {
        "name": student.name,
        "student_id": student.student_id,
        "department": student.department,
        "semester": student.semester,
        "status": student.status,
        "email": student.email,
        "phone": student.phone,
        "gender": student.gender,
    }


def role_required(*allowed_roles):
    def decorator(view_func):
        @wraps(view_func)
        def wrapper(request, *args, **kwargs):

            if not request.user.is_authenticated:
                return JsonResponse(
                    {"error": "Please login first"},
                    status=401
                )

            if request.user.is_superuser:
                return view_func(request, *args, **kwargs)

            try:
                user_role = request.user.userprofile.role
            except UserProfile.DoesNotExist:
                return JsonResponse(
                    {"error": "User profile not found"},
                    status=403
                )

            if user_role not in allowed_roles:
                return JsonResponse(
                    {"error": "Permission denied"},
                    status=403
                )

            return view_func(request, *args, **kwargs)

        return wrapper
    return decorator


def _student_attendance_queryset(student):
    return Attendance.objects.filter(student=student).select_related(
        "course"
    ).order_by("-date", "course__course_code")


def _student_attendance_summary(records):
    total = records.count()
    present = records.filter(status="present").count()
    return {
        "total": total,
        "present": present,
        "absent": records.filter(status="absent").count(),
        "late": records.filter(status="late").count(),
        "attendance_rate": round(present * 100.0 / total, 2) if total else None,
    }


def _student_attendance_course_summaries(student, records):
    summaries = {}
    for enrollment in Enrollment.objects.filter(student=student).select_related("course"):
        course = enrollment.course
        summaries[course.id] = {
            "course_id": course.id,
            "course_code": course.course_code,
            "course_title": course.title,
            "total_classes": 0,
            "present": 0,
            "absent": 0,
            "late": 0,
        }

    for record in records:
        summary = summaries.setdefault(record.course_id, {
            "course_id": record.course_id,
            "course_code": record.course.course_code,
            "course_title": record.course.title,
            "total_classes": 0,
            "present": 0,
            "absent": 0,
            "late": 0,
        })
        summary["total_classes"] += 1
        summary[record.status] += 1

    course_summaries = list(summaries.values())
    for summary in course_summaries:
        total = summary["total_classes"]
        summary["attendance_percentage"] = (
            round(summary["present"] * 100.0 / total, 2) if total else 0
        )
    return sorted(course_summaries, key=lambda summary: summary["course_code"])


def _serialize_student_attendance(record):
    return {
        "id": record.id,
        "course_code": record.course.course_code,
        "course_title": record.course.title,
        "date": record.date.isoformat(),
        "status": record.status,
    }


def _student_results_queryset(student):
    return Result.objects.filter(
        student=student,
        status="published",
    ).select_related("course").order_by("-exam_date", "-updated_at")


def _student_result_percentage(result):
    if not result.total_marks:
        return None
    return round(
        float(result.marks_obtained) * 100.0 / float(result.total_marks),
        2,
    )


def _serialize_student_result(result):
    percentage = _student_result_percentage(result)
    return {
        "id": result.id,
        "course_code": result.course.course_code,
        "course_title": result.course.title,
        "exam_type": result.exam_type,
        "marks_obtained": str(result.marks_obtained),
        "total_marks": str(result.total_marks),
        "percentage": percentage,
        "grade": grade_for_percentage(percentage) if percentage is not None else None,
        "exam_date": result.exam_date.isoformat(),
    }


def _student_results_summary(results):
    percentages = []
    for result in results:
        percentage = _student_result_percentage(result)
        if percentage is not None:
            percentages.append(percentage)

    return {
        "total": len(results),
        "average_percentage": (
            round(sum(percentages) / len(percentages), 2) if percentages else None
        ),
    }


def hello(request):
    return HttpResponse("Hello, University Management System!")


def _clean_student_optional_fields(data, partial=False):
    cleaned_fields = {}
    gender_choices = dict(Student._meta.get_field("gender").choices)

    for field_name in ("email", "phone", "gender"):
        if partial and field_name not in data:
            continue

        value = data.get(field_name, "")
        if not isinstance(value, str):
            return None, f"{field_name.capitalize()} must be a string"

        value = value.strip()
        if field_name == "gender" and value and value not in gender_choices:
            return None, "Invalid gender"

        try:
            value = Student._meta.get_field(field_name).clean(value, None)
        except ValidationError:
            if field_name == "email":
                return None, "Invalid email address"
            if field_name == "phone":
                return None, "Phone number must be 20 characters or fewer"
            return None, f"Invalid {field_name}"

        cleaned_fields[field_name] = value

    return cleaned_fields, None


@approved_teacher_required
def _teacher_student_info(request):
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    students = Student.objects.filter(
        enrollments__course_id__in=course_ids,
    ).distinct()
    return _serialize_student_list(request, students)


def _serialize_student_list(request, students):
    search = request.GET.get('search')
    department = request.GET.get('department')
    status = request.GET.get('status')

    if search:
        students = students.filter(
            Q(name__icontains=search) | Q(student_id__icontains=search)
        )

    if department:
        students = students.filter(department__iexact=department)

    if status:
        students = students.filter(status=status)

    students = students.prefetch_related(
        Prefetch(
            "enrollments",
            queryset=Enrollment.objects.select_related("course"),
        )
    )

    data = []
    for student in students:
        data.append({
            'name': student.name,
            'student_id': student.student_id,
            'department': student.department,
            'semester': student.semester,
            'status': student.status,
            'email': student.email,
            'phone': student.phone,
            'gender': student.gender,
            'courses': [
                enrollment.course.title
                for enrollment in student.enrollments.all()
            ],
        })

    return JsonResponse(data, safe=False)


@role_required("admin", "teacher")
def student_info(request):
    if not request.user.is_superuser and request.user.userprofile.role == "teacher":
        return _teacher_student_info(request)

    students = Student.objects.all()
    return _serialize_student_list(request, students)

@role_required("admin")
def pending_students(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)

    profiles = UserProfile.objects.filter(
        role="student",
        status="pending",
    ).select_related("user", "student").order_by("user__date_joined")
    students = []
    for profile in profiles:
        student = profile.student
        students.append({
            "username": profile.user.username,
            "email": profile.user.email,
            "date_joined": profile.user.date_joined,
            "status": profile.status,
            "student_id": student.student_id if student else None,
            "name": student.name if student else None,
            "phone": student.phone if student else None,
            "department": student.department if student else None,
            "semester": student.semester if student else None,
            "academic_year": student.academic_year if student else None,
        })

    return JsonResponse({
        "total_pending": len(students),
        "students": students,
    })


@role_required("admin")
def approve_student(request, username):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)

    try:
        profile = UserProfile.objects.select_related("student").get(
            user__username=username,
            role="student",
            status="pending",
        )
    except UserProfile.DoesNotExist:
        return JsonResponse({"error": "Pending student not found"}, status=404)

    if profile.student is None:
        return JsonResponse({"error": "Student profile not found"}, status=400)

    profile.status = "approved"
    profile.save(update_fields=["status"])
    return JsonResponse({
        "success": True,
        "message": "Student approved successfully",
    })


@role_required("admin")
def reject_student(request, username):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)

    try:
        profile = UserProfile.objects.get(
            user__username=username,
            role="student",
            status="pending",
        )
    except UserProfile.DoesNotExist:
        return JsonResponse({"error": "Pending student not found"}, status=404)

    profile.status = "rejected"
    profile.save(update_fields=["status"])
    return JsonResponse({
        "success": True,
        "message": "Student rejected successfully",
    })


@approved_teacher_required
def _teacher_student_detail(request, student_id):
    student = Student.objects.filter(
        student_id=student_id,
        enrollments__course__assigned_teacher=request.teacher,
    ).first()
    if student is None:
        return JsonResponse({"error": "Permission denied"}, status=403)
    return JsonResponse(_serialize_student(student))


@role_required("admin", "teacher", "student")
def student_detail(request, student_id):
    if not request.user.is_superuser:
        role = request.user.userprofile.role
        if role == "teacher":
            return _teacher_student_detail(request, student_id)
        if role == "student":
            own_student, error = _approved_student_for_request(request)
            if error:
                return error
            if own_student.student_id != student_id:
                return JsonResponse(
                    {"error": "You are not allowed to access this student's details"},
                    status=403,
                )
            return JsonResponse(_serialize_student(own_student))

    student = get_object_or_404(Student, student_id=student_id)
    return JsonResponse(_serialize_student(student))


@approved_student_required
def student_me(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    return JsonResponse({
        "success": True,
        "student": _serialize_student(request.student),
    })


def _student_dashboard_data(student):
    enrollments = Enrollment.objects.filter(student=student).select_related(
        "course", "course__department"
    ).order_by("course__course_code")
    courses = [
        {
            "course_code": enrollment.course.course_code,
            "title": enrollment.course.title,
            "semester": enrollment.course.semester,
        }
        for enrollment in enrollments
    ]

    attendance = _student_attendance_queryset(student)
    results = list(_student_results_queryset(student))

    return {
        "success": True,
        "student": _serialize_student(student),
        "enrolled_course_count": len(courses),
        "courses": courses,
        "attendance_summary": _student_attendance_summary(attendance),
        "results_summary": _student_results_summary(results),
        "recent_results": [
            _serialize_student_result(result) for result in results[:5]
        ],
    }


@approved_student_required
def student_dashboard(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    return JsonResponse(_student_dashboard_data(request.student))


@approved_student_required
def student_attendance(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)

    records = _student_attendance_queryset(request.student)
    return JsonResponse({
        "success": True,
        "total_records": records.count(),
        "summary": _student_attendance_summary(records),
        "course_summaries": _student_attendance_course_summaries(
            request.student,
            records,
        ),
        "attendance": [
            _serialize_student_attendance(record)
            for record in records
        ],
    })


@approved_student_required
def student_results(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)

    results = list(_student_results_queryset(request.student))
    return JsonResponse({
        "success": True,
        "total_results": len(results),
        "summary": _student_results_summary(results),
        "results": [_serialize_student_result(result) for result in results],
    })


@approved_student_required
def student_assignments(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)

    assignments = Assignment.objects.filter(
        course__enrollments__student=request.student,
    ).select_related("course").prefetch_related(
        Prefetch(
            "submissions",
            queryset=AssignmentSubmission.objects.filter(student=request.student),
            to_attr="student_submissions",
        )
    ).distinct().order_by("due_date", "id")

    serialized = []
    for assignment in assignments:
        submission = next(iter(assignment.student_submissions), None)
        item = {
            "id": assignment.id,
            "course_id": assignment.course_id,
            "course_code": assignment.course.course_code,
            "course_title": assignment.course.title,
            "title": assignment.title,
            "description": assignment.description,
            "due_date": assignment.due_date.isoformat(),
            "total_marks": str(assignment.total_marks),
            "submission_status": "not_submitted",
        }
        if submission is not None:
            item.update({
                "submission_id": submission.id,
                "submission_status": (
                    "graded" if submission.marks is not None else "submitted"
                ),
                "submission_text": submission.submission_text,
                "submitted_at": submission.submitted_at.isoformat(),
                "has_file": bool(submission.file),
            })
            if submission.file:
                item["file_download_url"] = reverse(
                    "student_assignment_submission_download",
                    args=[submission.id],
                )
            if submission.marks is not None:
                item.update({
                    "marks": str(submission.marks),
                    "feedback": submission.feedback,
                    "graded_at": (
                        submission.graded_at.isoformat()
                        if submission.graded_at else None
                    ),
                })
        serialized.append(item)

    return JsonResponse({
        "success": True,
        "total_assignments": len(serialized),
        "assignments": serialized,
    })


@approved_student_required
def student_assignment_submit(request, assignment_id):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)

    uploaded_file = request.FILES.get("file")
    if set(request.FILES) - {"file"}:
        return JsonResponse({"error": "Only the file field is accepted"}, status=400)
    if request.content_type == "application/json":
        try:
            data = json.loads(request.body or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            return JsonResponse({"error": "Invalid JSON structure"}, status=400)
    else:
        data = request.POST.dict()
    if not isinstance(data, dict):
        return JsonResponse({"error": "JSON body must be an object"}, status=400)
    protected_fields = {
        "assignment", "assignment_id", "student", "student_id", "marks",
        "feedback", "graded_by", "graded_at", "submitted_at", "file",
    }
    if protected_fields.intersection(data):
        return JsonResponse(
            {"error": "Assignment, student, and grading fields are read-only"},
            status=400,
        )

    submission_text = data.get("submission_text", "")
    if not isinstance(submission_text, str):
        return JsonResponse({"error": "submission_text must be a string"}, status=400)
    submission_text = submission_text.strip()
    if not submission_text and uploaded_file is None:
        return JsonResponse(
            {"error": "Provide submission_text, a file, or both"}, status=400
        )
    if uploaded_file is not None:
        try:
            AssignmentSubmission._meta.get_field("file").clean(uploaded_file, None)
        except ValidationError as error:
            return JsonResponse(
                {"error": "; ".join(error.messages)}, status=400
            )

    try:
        assignment = Assignment.objects.select_related("course").get(
            pk=assignment_id,
            course__enrollments__student=request.student,
        )
    except Assignment.DoesNotExist:
        return JsonResponse(
            {"error": "Assignment not found or not available to this student"},
            status=404,
        )

    if timezone.now() > assignment.due_date:
        return JsonResponse({"error": "Assignment deadline has passed"}, status=409)

    submission, created = AssignmentSubmission.objects.get_or_create(
        assignment=assignment,
        student=request.student,
        defaults={
            "submission_text": submission_text,
            **({"file": uploaded_file} if uploaded_file is not None else {}),
        },
    )
    if not created:
        previous_file_name = submission.file.name if submission.file else ""
        submission.submission_text = submission_text
        if uploaded_file is not None:
            submission.file = uploaded_file
        # A new response must be graded again; do not retain feedback for old work.
        submission.marks = None
        submission.feedback = ""
        submission.graded_by = None
        submission.graded_at = None
        update_fields = [
            "submission_text",
            "submitted_at",
            "marks",
            "feedback",
            "graded_by",
            "graded_at",
        ]
        if uploaded_file is not None:
            update_fields.append("file")
        submission.save(update_fields=update_fields)
        if uploaded_file is not None and previous_file_name:
            # Upload names are generated under this directory; do not delete
            # unexpected legacy paths from storage.
            old_path = PurePosixPath(previous_file_name)
            if (
                old_path.parts
                and old_path.parts[0] == "assignment_submissions"
                and ".." not in old_path.parts
            ):
                submission.file.storage.delete(previous_file_name)

    return JsonResponse({
        "success": True,
        "message": "Assignment submitted" if created else "Submission updated",
        "submission": {
            "id": submission.id,
            "assignment_id": assignment.id,
            "submission_text": submission.submission_text,
            "submission_status": "submitted",
            "submitted_at": submission.submitted_at.isoformat(),
            "has_file": bool(submission.file),
            "file_download_url": (
                reverse("student_assignment_submission_download", args=[submission.id])
                if submission.file else None
            ),
        },
    }, status=201 if created else 200)


@approved_student_required
def student_assignment_submission_download(request, submission_id):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    submission = get_object_or_404(
        AssignmentSubmission.objects.filter(
            student=request.student,
            assignment__course__enrollments__student=request.student,
        ),
        pk=submission_id,
    )
    return assignment_file_download_response(submission.file)


def _serialize_admin_result(result):
    data = serialize_result(result)
    data.pop("editable")
    data.update({
        "department": result.course.department.name,
        "department_code": result.course.department.code,
        "teacher_id": result.created_by_id,
        "teacher_name": result.created_by.full_name,
        "employee_id": result.created_by.employee_id,
    })
    return data


def _admin_result_filter_id(request, parameter):
    value = request.GET.get(parameter)
    if value is None:
        return None, None
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        return None, JsonResponse(
            {"success": False, "error": f"{parameter} must be a positive integer"},
            status=400,
        )
    if parsed <= 0:
        return None, JsonResponse(
            {"success": False, "error": f"{parameter} must be a positive integer"},
            status=400,
        )
    return parsed, None


@role_required("admin")
def admin_results(request):
    if request.method != "GET":
        return JsonResponse(
            {"success": False, "error": "Only GET method is allowed"},
            status=405,
        )

    filter_values = {}
    for parameter in ("course", "student", "teacher"):
        value, error = _admin_result_filter_id(request, parameter)
        if error:
            return error
        filter_values[parameter] = value

    exam_type = request.GET.get("exam_type")
    if exam_type is not None:
        exam_type = exam_type.strip()
        if not exam_type:
            return JsonResponse(
                {"success": False, "error": "exam_type cannot be empty"},
                status=400,
            )

    status = request.GET.get("status")
    if status is not None and status not in dict(Result.STATUS_CHOICES):
        return JsonResponse(
            {"success": False, "error": "Invalid result status"},
            status=400,
        )

    exam_date = request.GET.get("date")
    if exam_date is not None:
        try:
            parsed_date = datetime.strptime(exam_date, "%Y-%m-%d").date()
        except (TypeError, ValueError):
            return JsonResponse(
                {"success": False, "error": "date must use YYYY-MM-DD format"},
                status=400,
            )
        if parsed_date.isoformat() != exam_date:
            return JsonResponse(
                {"success": False, "error": "date must use YYYY-MM-DD format"},
                status=400,
            )
        exam_date = parsed_date

    results = Result.objects.select_related(
        "student",
        "course__department",
        "created_by",
    )
    if filter_values["course"] is not None:
        results = results.filter(course_id=filter_values["course"])
    if filter_values["student"] is not None:
        results = results.filter(student_id=filter_values["student"])
    if filter_values["teacher"] is not None:
        results = results.filter(created_by_id=filter_values["teacher"])
    if exam_type is not None:
        results = results.filter(exam_type__iexact=exam_type)
    if status is not None:
        results = results.filter(status=status)
    if exam_date is not None:
        results = results.filter(exam_date=exam_date)

    results = results.order_by("-exam_date", "-updated_at")
    serialized_results = [_serialize_admin_result(result) for result in results]
    return JsonResponse({
        "success": True,
        "total_results": len(serialized_results),
        "results": serialized_results,
    })


def _admin_result_transition(request, result_id, target_status, message):
    if request.method != "POST":
        return JsonResponse(
            {"success": False, "error": "Only POST method is allowed"},
            status=405,
        )
    try:
        result = Result.objects.select_related(
            "student",
            "course__department",
            "created_by",
        ).get(pk=result_id)
    except Result.DoesNotExist:
        return JsonResponse(
            {"success": False, "error": "Result not found"},
            status=404,
        )
    if result.status != "submitted":
        return JsonResponse(
            {"success": False, "error": "Only submitted results can be reviewed"},
            status=409,
        )

    updated_at = timezone.now()
    updated_count = Result.objects.filter(
        pk=result.pk,
        status="submitted",
    ).update(status=target_status, updated_at=updated_at)
    if not updated_count:
        return JsonResponse(
            {"success": False, "error": "Only submitted results can be reviewed"},
            status=409,
        )
    result.status = target_status
    result.updated_at = updated_at
    return JsonResponse({
        "success": True,
        "message": message,
        "result": _serialize_admin_result(result),
    })


@role_required("admin")
def admin_result_publish(request, result_id):
    return _admin_result_transition(
        request,
        result_id,
        "published",
        "Result published",
    )


@role_required("admin")
def admin_result_reject(request, result_id):
    return _admin_result_transition(
        request,
        result_id,
        "draft",
        "Result returned to draft",
    )


@approved_student_required
def student_notices(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)

    notices = Notice.objects.select_related("created_by").order_by("-created_at")
    notice_list = [_serialize_notice(notice) for notice in notices]
    return JsonResponse({
        "success": True,
        "total_notices": len(notice_list),
        "notices": notice_list,
    })


@role_required('admin')
def create_student(request):
    if request.method != 'POST':
        return JsonResponse(
            {'error': 'Only POST method is allowed'},
            status=405
        )

    try:
        data = json.loads(request.body)

        name = data.get('name')
        student_id = data.get('student_id')
        department = data.get('department')
        semester = data.get('semester')
        if semester is not None:
            try:
                semester = int(semester)
            except (ValueError, TypeError):
                return JsonResponse(
                    {'error': 'Semester must be a positive integer'},
                    status=400
                )
        status = data.get('status', 'active')

        optional_fields, validation_error = _clean_student_optional_fields(data)
        if validation_error:
            return JsonResponse({'error': validation_error}, status=400)

        if not all([name, student_id, department, semester]):
            return JsonResponse(
                {'error': 'All required fields must be provided'},
                status=400
            )

        if not isinstance(semester, int) or isinstance(semester, bool) or semester < 1:
            return JsonResponse(
                {'error': 'Semester must be a positive integer'},
                status=400
            )

        if Student.objects.filter(student_id=student_id).exists():
            return JsonResponse(
                {'error': 'This student ID already exists'},
                status=400
            )

        if status not in ['active', 'inactive']:
            return JsonResponse(
                {'error': 'Invalid student status'},
                status=400
            )

        student = Student.objects.create(
            name=name,
            student_id=student_id,
            department=department,
            semester=semester,
            status=status,
            **optional_fields
        )

        return JsonResponse({
            'message': 'Student created successfully',
            'student_id': student.student_id
        }, status=201)

    except (json.JSONDecodeError, ValueError, TypeError):
        return JsonResponse(
            {'error': 'Invalid input data'},
            status=400
        )


def test_create_student(request):
    return HttpResponse("""
        <h2>Create Student</h2>

        <form id="student-form">
            <input name="name" placeholder="Name" required><br>
            <input name="student_id" placeholder="Student ID" required><br>
            <input name="department" placeholder="Department" required><br>
            <input name="semester" type="number" min="1" placeholder="Semester" required><br>

    <select name="status" required>
    <option value="active">Active</option>
    <option value="inactive">Inactive</option>
</select><br>

<button type="submit">Create Student</button>
        </form>

        <p id="result"></p>

        <script>
            const form = document.getElementById('student-form');
            const result = document.getElementById('result');

            form.addEventListener('submit', async function(event) {
                event.preventDefault();

                const formData = new FormData(form);
                const data = Object.fromEntries(formData.entries());

                const response = await fetch('/student/create/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(data)
                });

                const resultData = await response.json();
                result.textContent = JSON.stringify(resultData);
            });
        </script>
    """)
@role_required('admin')
def update_student(request, student_id):
    if request.method != 'PUT':
        return JsonResponse(
            {'error': 'Only PUT method is allowed'},
            status=405
        )

    student = get_object_or_404(Student, student_id=student_id)

    try:
        data = json.loads(request.body)
        optional_fields, validation_error = _clean_student_optional_fields(
            data,
            partial=True,
        )
        if validation_error:
            return JsonResponse({'error': validation_error}, status=400)

        name = data.get('name')
        department = data.get('department')
        semester = data.get('semester')
        status = data.get('status')

        if semester is not None:
            try:
                semester = int(semester)
            except (ValueError, TypeError):
                return JsonResponse(
                    {'error': 'Semester must be a positive integer'},
                    status=400
                )

        if name is not None:
            student.name = name
        if department is not None:
            student.department = department
        if semester is not None:
            if not isinstance(semester, int) or isinstance(semester, bool) or semester < 1:
                return JsonResponse({'error': 'Semester must be a positive integer'}, status=400)
            student.semester = semester
        if status is not None:
            if status not in dict(Student.STATUS_CHOICES):
                return JsonResponse({'error': 'Invalid student status'}, status=400)
            student.status = status
        for field_name, value in optional_fields.items():
            setattr(student, field_name, value)

        student.save()
        return JsonResponse({
            'message': 'Student updated successfully',
            'student_id': student.student_id,
        })
    except (json.JSONDecodeError, TypeError, ValueError):
        return JsonResponse({'error': 'Invalid JSON'}, status=400)


@role_required('admin')
def delete_student(request, student_id):
    if request.method != 'DELETE':
        return JsonResponse(
            {'error': 'Only DELETE method is allowed'},
            status=405
        )

    student = get_object_or_404(Student, student_id=student_id)
    student.delete()

    return JsonResponse({
        'message': 'Student deleted successfully',
        'student_id': student_id,
    })
def test_delete_student(request):
    return HttpResponse("""
        <h2>Delete Student</h2>

        <form id="delete-form">
            <input name="student_id" placeholder="Student ID" required>
            <button type="submit">Delete Student</button>
        </form>

        <p id="result"></p>

        <script>
            const form = document.getElementById('delete-form');
            const result = document.getElementById('result');

            form.addEventListener('submit', async function(event) {
                event.preventDefault();

                const studentId = new FormData(form).get('student_id');

                const response = await fetch(
                    `/student/${studentId}/delete/`,
                    { method: 'DELETE' }
                );

                const responseText = await response.text();
                result.textContent = 'HTTP ' + response.status + ': ' + responseText;
            });
        </script>
    """)
def test_update_student(request):
    return HttpResponse("""
        <h2>Update Student</h2>

        <form id="update-form">
            <input name="student_id" placeholder="Student ID" required><br>
            <input name="name" placeholder="New name" required><br>
            <input name="department" placeholder="New department" required><br>
            <input name="semester" type="number" min="1" placeholder="New semester" required><br>
             <select name="status">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
            </select><br>
            <button type="submit">Update Student</button>
        </form>

        <p id="result"></p>

        <script>
    const form = document.getElementById('update-form');
    const result = document.getElementById('result');

    form.addEventListener('submit', async function(event) {
        event.preventDefault();
        result.textContent = 'Updating...';

        try {
            const formData = new FormData(form);
            const data = Object.fromEntries(formData.entries());
            const studentId = data.student_id;
            delete data.student_id;

            const response = await fetch(`/student/${studentId}/update/`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            const responseText = await response.text();
            result.textContent = 'HTTP ' + response.status + ': ' + responseText; 
        } catch (error) {
            result.textContent = 'Request failed: ' + error.message;
        }
    });
</script>
    """)

@login_required_api
def student_courses(request, student_id):

    student = get_object_or_404(Student, student_id=student_id)

    # Check user role
    profile = get_object_or_404(UserProfile, user=request.user)

    # Student can access only their own courses
    if profile.role == "student":
        own_student, error = _approved_student_for_request(request)
        if error:
            return error
        if own_student.pk != student.pk:
            return JsonResponse(
                {"error": "You are not allowed to access this student's courses"},
                status=403
            )

    # Only Admin and Student can access this API
    elif profile.role != "admin":
        return JsonResponse(
            {"error": "Permission denied"},
            status=403
        )

    enrollments = Enrollment.objects.filter(
        student=student
    ).select_related("course")

    data = []

    for enrollment in enrollments:
        course = enrollment.course
        schedules = course.schedules.all()

        data.append({
            "course_code": course.course_code,
            "title": course.title,
            "credits": course.credits,
            "semester": course.semester,
            "department": course.department.name,
            "description": course.description,
            "instructor_name": course.instructor_name,
            "instructor_email": course.instructor_email,
            "schedules": [
                {
                    "day": schedule.day,
                    "start_time": schedule.start_time.strftime("%H:%M"),
                    "end_time": schedule.end_time.strftime("%H:%M"),
                    "room": schedule.room,
                }
                for schedule in schedules
            ],
        })

    return JsonResponse(data, safe=False)

@ensure_csrf_cookie
def register_user(request):
    def registration_error(message, status=400):
        return JsonResponse(
            {"success": False, "error": message},
            status=status,
        )

    if request.method != "POST":
        return registration_error("Only POST method is allowed", 405)

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return registration_error("Invalid JSON")

    if not isinstance(data, dict):
        return registration_error("JSON data must be an object")

    def required_text(field_name):
        value = data.get(field_name)
        if not isinstance(value, str):
            return None, f"{field_name} must be a string"
        value = value.strip()
        if not value:
            return None, f"{field_name} is required"
        return value, None

    def clean_model_field(model, field_name, value):
        try:
            return model._meta.get_field(field_name).clean(value, None), None
        except ValidationError as error:
            return None, " ".join(error.messages)

    role, error = required_text("role")
    if error:
        return registration_error(error)
    role = role.lower()
    if role not in ("student", "teacher"):
        return registration_error("Role must be student or teacher")

    values = {}
    common_fields = (
        "username",
        "email",
        "full_name",
        "phone",
        "date_of_birth",
        "gender",
        "department",
    )
    for field_name in common_fields:
        value, error = required_text(field_name)
        if error:
            return registration_error(error)
        values[field_name] = value

    password = data.get("password")
    confirm_password = data.get("confirm_password")
    if not isinstance(password, str) or not password:
        return registration_error("password is required")
    if not isinstance(confirm_password, str) or not confirm_password:
        return registration_error("confirm_password is required")
    if password != confirm_password:
        return registration_error("Passwords do not match")

    values["email"] = values["email"].lower()
    values["gender"] = values["gender"].lower()
    for model, field_name in (
        (User, "username"),
        (User, "email"),
        (Teacher, "email"),
        (Teacher, "full_name"),
        (Teacher, "phone"),
        (Teacher, "gender"),
    ):
        cleaned, error = clean_model_field(model, field_name, values[field_name])
        if error:
            return registration_error(f"Invalid {field_name}: {error}")
        values[field_name] = cleaned

    try:
        validate_email(values["email"])
    except ValidationError as error:
        return registration_error(f"Invalid email: {' '.join(error.messages)}")

    try:
        parsed_dates = {
            "date_of_birth": date.fromisoformat(values["date_of_birth"]),
        }
    except ValueError:
        return registration_error("date_of_birth must be a valid YYYY-MM-DD date")

    department = Department.objects.filter(status="active").filter(
        Q(name__iexact=values["department"]) | Q(code__iexact=values["department"])
    ).first()
    if department is None:
        return registration_error("Select a valid active department")
    department_value = department.code

    student = None
    teacher_fields = {}
    if role == "student":
        student_id, error = required_text("student_id")
        if error:
            return registration_error(error)
        student_id, error = clean_model_field(Student, "student_id", student_id)
        if error:
            return registration_error(f"Invalid student_id: {error}")

        semester_value = data.get("semester")
        if isinstance(semester_value, bool):
            return registration_error("semester must be a positive integer")
        try:
            if (
                isinstance(semester_value, float)
                and not semester_value.is_integer()
            ):
                raise ValueError
            semester = int(semester_value)
        except (TypeError, ValueError):
            return registration_error("semester must be a positive integer")
        if semester < 1:
            return registration_error("semester must be a positive integer")

        academic_year, error = required_text("academic_year")
        if error:
            return registration_error(error)
        academic_year, error = clean_model_field(
            Student, "academic_year", academic_year
        )
        if error:
            return registration_error(f"Invalid academic_year: {error}")

        student = Student.objects.filter(student_id__iexact=student_id).first()
        if student is None:
            return registration_error("Student ID not found", 404)
        if UserProfile.objects.filter(student=student).exists():
            return registration_error("This Student ID is already linked")

        values["student_id"] = student_id
        values["semester"] = semester
        values["academic_year"] = academic_year
    else:
        teacher_required = (
            "employee_id",
            "designation",
            "qualification",
            "join_date",
        )
        for field_name in teacher_required:
            value, error = required_text(field_name)
            if error:
                return registration_error(error)
            teacher_fields[field_name] = value

        for field_name in ("employee_id", "designation", "qualification"):
            cleaned, error = clean_model_field(
                Teacher, field_name, teacher_fields[field_name]
            )
            if error:
                return registration_error(f"Invalid {field_name}: {error}")
            teacher_fields[field_name] = cleaned

        try:
            parsed_dates["join_date"] = date.fromisoformat(
                teacher_fields["join_date"]
            )
        except ValueError:
            return registration_error("join_date must be a valid YYYY-MM-DD date")

        experience_value = data.get("experience")
        if isinstance(experience_value, bool):
            return registration_error("experience must be a non-negative integer")
        try:
            experience = int(experience_value)
            if isinstance(experience_value, float) and not experience_value.is_integer():
                raise ValueError
            experience = Teacher._meta.get_field("experience").clean(
                experience, None
            )
        except (TypeError, ValueError, ValidationError):
            return registration_error("experience must be a non-negative integer")
        teacher_fields["experience"] = experience

        if Teacher.objects.filter(employee_id__iexact=teacher_fields["employee_id"]).exists():
            return registration_error("This employee ID already exists")

    if User.objects.filter(username__iexact=values["username"]).exists():
        return registration_error("Username already exists")

    email_in_use = (
        User.objects.filter(email__iexact=values["email"]).exists()
        or Teacher.objects.filter(email__iexact=values["email"]).exists()
    )
    student_email_matches = Student.objects.filter(email__iexact=values["email"])
    if student is not None:
        student_email_matches = student_email_matches.exclude(pk=student.pk)
    if email_in_use or student_email_matches.exists():
        return registration_error("Email address is already in use")

    try:
        validate_password(
            password,
            user=User(username=values["username"], email=values["email"]),
        )
    except ValidationError as error:
        return registration_error(f"Password is invalid: {' '.join(error.messages)}")

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=values["username"],
                email=values["email"],
                password=password
            )

            if role == "student":
                student.name = values["full_name"]
                student.email = values["email"]
                student.phone = values["phone"]
                student.date_of_birth = parsed_dates["date_of_birth"]
                student.gender = values["gender"]
                student.department = department_value
                student.semester = values["semester"]
                student.academic_year = values["academic_year"]
                student.save(update_fields=[
                    "name",
                    "email",
                    "phone",
                    "date_of_birth",
                    "gender",
                    "department",
                    "semester",
                    "academic_year",
                ])

            UserProfile.objects.create(
                user=user,
                role=role,
                student=student,
                status="pending"
            )

            if role == "teacher":
                Teacher.objects.create(
                    user=user,
                    full_name=values["full_name"],
                    email=values["email"],
                    phone=values["phone"],
                    date_of_birth=parsed_dates["date_of_birth"],
                    gender=values["gender"],
                    employee_id=teacher_fields["employee_id"],
                    department=department_value,
                    designation=teacher_fields["designation"],
                    qualification=teacher_fields["qualification"],
                    experience=teacher_fields["experience"],
                    join_date=parsed_dates["join_date"],
                )
    except IntegrityError:
        return registration_error(
            "A user, Student ID, or employee ID with these details already exists"
        )

    return JsonResponse({
        "success": True,
        "message": "Registration successful",
        "username": values["username"],
        "role": role,
    })

def test_register(request):
    return HttpResponse("""
        <h2>Register Test</h2>

        <input id="username" placeholder="Username"><br><br>
        <input id="email" type="email" placeholder="Email"><br><br>

        <input id="password" type="password" placeholder="Password"><br><br>

        <select id="role">
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
        </select><br><br>

        <div id="studentIdField">
    <input id="student_id" type="text" placeholder="Student ID">
</div><br>
<div id="teacherFields" style="display:none;">

    <input id="full_name" placeholder="Full Name"><br><br>

    <input id="phone" type="text" placeholder="Phone"><br><br>

    <input id="date_of_birth" type="date"><br><br>

    <select id="gender">
        <option value="">Select Gender</option>
        <option value="male">Male</option>
        <option value="female">Female</option>
        <option value="other">Other</option>
    </select><br><br>

    <input id="employee_id" placeholder="Employee ID"><br><br>

    <input id="department" placeholder="Department"><br><br>

    <input id="designation" placeholder="Designation"><br><br>

    <input id="qualification" placeholder="Qualification"><br><br>

    <input id="experience" type="number" min="0" placeholder="Experience (Years)"><br><br>

    <input id="join_date" type="date"><br><br>

</div>

        <button onclick="registerUser()">Register</button>
        <pre id="result"></pre>

        <script>
       document.getElementById('role').addEventListener('change', function() {
    const studentField = document.getElementById('studentIdField');
    const teacherFields = document.getElementById('teacherFields');

    studentField.style.display =
        this.value === 'student' ? 'block' : 'none';

    teacherFields.style.display =
        this.value === 'teacher' ? 'block' : 'none';
});
        async function registerUser() {
            const response = await fetch('/register/', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    username: document.getElementById('username').value,
                    email: document.getElementById('email').value,
                    password: document.getElementById('password').value,
                    role: document.getElementById('role').value,
                    student_id: document.getElementById('student_id').value,
                    full_name: document.getElementById('full_name').value,
                    phone: document.getElementById('phone').value,
                    date_of_birth: document.getElementById('date_of_birth').value,
                    gender: document.getElementById('gender').value,
                    employee_id: document.getElementById('employee_id').value,
                    department: document.getElementById('department').value,
                    designation: document.getElementById('designation').value,
                    qualification: document.getElementById('qualification').value,
                    experience: document.getElementById('experience').value,
                    join_date: document.getElementById('join_date').value
                })
            });

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)

@ensure_csrf_cookie
def logout_user(request):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)
    logout(request)
    return JsonResponse({"success": True, "message": "Logout successful"})


@ensure_csrf_cookie
def login_user(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    try:
        data = json.loads(request.body)
        username = data["username"]
        password = data["password"]
    except (json.JSONDecodeError, KeyError, TypeError):
        return JsonResponse(
            {"error": "username and password are required"},
            status=400
        )

    user = authenticate(request, username=username, password=password)

    if user is None:
        return JsonResponse(
            {"error": "Invalid username or password"},
            status=401
        )

    try:
        profile = user.userprofile
    except UserProfile.DoesNotExist:
        return JsonResponse(
            {"error": "User profile not found"},
            status=403
        )

    if profile.status == "pending":
        return JsonResponse(
            {"error": "Your account is waiting for admin approval"},
            status=403
        )

    if profile.status == "rejected":
        return JsonResponse(
            {"error": "Your registration has been rejected"},
            status=403
        )

    if profile.role == "student":
        if profile.status != "approved":
            return JsonResponse(
                {"error": "Student account is not approved"},
                status=403,
            )
        if profile.student_id is None:
            return JsonResponse(
                {"error": "Student profile not found"},
                status=403,
            )

    login(request, user)
    role = profile.role

    return JsonResponse({
        "message": "Login successful",
        "username": user.username,
        "role": role
    })


def test_login(request):
    return HttpResponse("""
        <h2>Login Test</h2>
        <input id="username" placeholder="Username"><br><br>
        <input id="password" type="password" placeholder="Password"><br><br>
        <button onclick="loginUser()">Login</button>
        <pre id="result"></pre>

        <script>
        async function loginUser() {
            const response = await fetch('/login/', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    username: document.getElementById('username').value,
                    password: document.getElementById('password').value
                })
            });
            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def pending_teachers(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    teachers = UserProfile.objects.filter(
        role="teacher",
        status="pending"
    ).select_related("user", "user__teacher")

    teacher_list = []

    for profile in teachers:
        teacher_data = {
            "username": profile.user.username,
            "email": profile.user.email,
            "date_joined": profile.user.date_joined,
            "status": profile.status,
        }

        try:
            teacher = profile.user.teacher
        except Teacher.DoesNotExist:
            pass
        else:
            teacher_data.update({
                "full_name": teacher.full_name,
                "phone": teacher.phone,
                "date_of_birth": teacher.date_of_birth,
                "gender": teacher.gender,
                "employee_id": teacher.employee_id,
                "department": teacher.department,
                "designation": teacher.designation,
                "qualification": teacher.qualification,
                "experience": teacher.experience,
                "join_date": teacher.join_date,
            })

        teacher_list.append(teacher_data)

    teacher_request_counts = UserProfile.objects.filter(
        role="teacher"
    ).aggregate(
        total_approved=Count("id", filter=Q(status="approved")),
        total_rejected=Count("id", filter=Q(status="rejected")),
        total_requests=Count("id"),
    )

    return JsonResponse({
        "total_pending": len(teacher_list),
        **teacher_request_counts,
        "teachers": teacher_list
    })

@role_required("admin")
def all_teachers(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    teachers = Teacher.objects.filter(
        user__userprofile__role="teacher",
        user__userprofile__status="approved"
    ).select_related("user", "user__userprofile")

    teacher_list = []

    for teacher in teachers:
        teacher_list.append({
            "id": teacher.id,
            "username": teacher.user.username,
            "full_name": teacher.full_name,
            "email": teacher.email,
            "phone": teacher.phone,
            "date_of_birth": teacher.date_of_birth,
            "gender": teacher.gender,
            "employee_id": teacher.employee_id,
            "department": teacher.department,
            "designation": teacher.designation,
            "qualification": teacher.qualification,
            "experience": teacher.experience,
            "join_date": teacher.join_date,
            "status": teacher.status,
        })

    return JsonResponse({
        "total_teachers": len(teacher_list),
        "teachers": teacher_list
    })


@role_required("admin")
def create_teacher(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON data"}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"error": "JSON data must be an object"}, status=400)

    required_fields = (
        "username",
        "email",
        "full_name",
        "phone",
        "gender",
        "department",
        "designation",
        "qualification",
    )
    cleaned = {}

    for field_name in required_fields:
        if field_name not in data:
            return JsonResponse(
                {"error": f"{field_name} is required"},
                status=400
            )
        value = data[field_name]
        if not isinstance(value, str):
            return JsonResponse(
                {"error": f"{field_name} must be a string"},
                status=400
            )

        value = value.strip()
        if not value:
            return JsonResponse(
                {"error": f"{field_name} is required"},
                status=400
            )

        if (
            field_name == "gender"
            and value not in dict(Teacher.GENDER_CHOICES)
        ):
            return JsonResponse({"error": "Invalid gender"}, status=400)

        model = User if field_name == "username" else Teacher
        try:
            cleaned[field_name] = model._meta.get_field(field_name).clean(
                value,
                None,
            )
        except ValidationError as error:
            return JsonResponse(
                {"error": f"{field_name}: {' '.join(error.messages)}"},
                status=400
            )

    if "password" not in data:
        return JsonResponse({"error": "password is required"}, status=400)
    password = data["password"]
    if not isinstance(password, str):
        return JsonResponse({"error": "password must be a string"}, status=400)
    if not password:
        return JsonResponse({"error": "password is required"}, status=400)

    try:
        validate_password(
            password,
            user=User(
                username=cleaned["username"],
                email=cleaned["email"],
            ),
        )
    except ValidationError as error:
        return JsonResponse(
            {"error": f"Password is invalid: {' '.join(error.messages)}"},
            status=400
        )

    for field_name in ("employee_id",):
        value = data.get(field_name, "")
        if not isinstance(value, str):
            return JsonResponse(
                {"error": f"{field_name} must be a string"},
                status=400
            )
        try:
            cleaned[field_name] = Teacher._meta.get_field(field_name).clean(
                value.strip(),
                None,
            ) or None
        except ValidationError as error:
            return JsonResponse(
                {"error": f"{field_name}: {' '.join(error.messages)}"},
                status=400
            )

    for field_name in ("date_of_birth", "join_date"):
        value = data.get(field_name, "")
        if value is None or value == "":
            cleaned[field_name] = None
            continue
        if not isinstance(value, str):
            return JsonResponse(
                {"error": f"{field_name} must be a string"},
                status=400
            )

        value = value.strip()
        if not value:
            cleaned[field_name] = None
            continue
        try:
            parsed_date = date.fromisoformat(value)
        except ValueError:
            return JsonResponse(
                {"error": f"{field_name} must use YYYY-MM-DD format"},
                status=400
            )
        if parsed_date.isoformat() != value:
            return JsonResponse(
                {"error": f"{field_name} must use YYYY-MM-DD format"},
                status=400
            )
        cleaned[field_name] = parsed_date

    gender_choices = dict(Teacher.GENDER_CHOICES)
    if cleaned["gender"] not in gender_choices:
        return JsonResponse({"error": "Invalid gender"}, status=400)

    status = data.get("status", "active")
    if not isinstance(status, str):
        return JsonResponse({"error": "status must be a string"}, status=400)
    status = status.strip().lower()
    if status not in dict(Teacher.STATUS_CHOICES):
        return JsonResponse({"error": "Invalid status"}, status=400)
    cleaned["status"] = status

    experience = data.get("experience", 0)
    if isinstance(experience, bool) or not isinstance(experience, (int, str)):
        return JsonResponse(
            {"error": "Experience must be a non-negative integer"},
            status=400
        )
    try:
        experience = int(experience)
        if experience < 0:
            raise ValueError
    except (TypeError, ValueError):
        return JsonResponse(
            {"error": "Experience must be a non-negative integer"},
            status=400
        )
    cleaned["experience"] = experience

    username = cleaned["username"]
    email = cleaned["email"]
    employee_id = cleaned["employee_id"]

    if User.objects.filter(username=username).exists():
        return JsonResponse({"error": "Username already exists"}, status=400)
    if (
        User.objects.filter(email__iexact=email).exists()
        or Teacher.objects.filter(email__iexact=email).exists()
    ):
        return JsonResponse({"error": "Email already exists"}, status=400)
    if employee_id and Teacher.objects.filter(employee_id=employee_id).exists():
        return JsonResponse(
            {"error": "Employee ID already exists"},
            status=400
        )

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
            )
            UserProfile.objects.create(
                user=user,
                role="teacher",
                status="approved",
            )
            teacher = Teacher.objects.create(
                user=user,
                full_name=cleaned["full_name"],
                email=email,
                phone=cleaned["phone"],
                date_of_birth=cleaned["date_of_birth"],
                gender=cleaned["gender"],
                employee_id=employee_id,
                department=cleaned["department"],
                designation=cleaned["designation"],
                qualification=cleaned["qualification"],
                experience=experience,
                join_date=cleaned["join_date"],
                status=status,
            )
    except IntegrityError:
        return JsonResponse(
            {"error": "Username, email, or employee ID already exists"},
            status=400
        )

    return JsonResponse(
        {
            "success": True,
            "message": "Teacher created successfully",
            "username": teacher.user.username,
        },
        status=201
    )


@role_required("admin")
def search_teachers(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    teachers = Teacher.objects.filter(
        user__userprofile__role="teacher",
        user__userprofile__status="approved"
    ).select_related("user", "user__userprofile")

    search = request.GET.get("search", "").strip()
    department = request.GET.get("department", "").strip()
    designation = request.GET.get("designation", "").strip()
    status = request.GET.get("status", "").strip()

    if search:
        teachers = teachers.filter(
            Q(full_name__icontains=search) |
            Q(email__icontains=search) |
            Q(user__username__icontains=search) |
            Q(employee_id__icontains=search) |
            Q(department__icontains=search) |
            Q(designation__icontains=search)
        )

    if department:
        teachers = teachers.filter(
            department__iexact=department
        )

    if designation:
        teachers = teachers.filter(
            designation__iexact=designation
        )

    if status:
        teachers = teachers.filter(status=status)
    if request.GET.get("assignable") == "true":
        teachers = teachers.filter(status="active", user__is_active=True)

    teacher_list = []

    for teacher in teachers:
        teacher_list.append({
            "id": teacher.id,
            "username": teacher.user.username,
            "full_name": teacher.full_name,
            "email": teacher.email,
            "phone": teacher.phone,
            "date_of_birth": teacher.date_of_birth,
            "gender": teacher.gender,
            "employee_id": teacher.employee_id,
            "department": teacher.department,
            "designation": teacher.designation,
            "qualification": teacher.qualification,
            "experience": teacher.experience,
            "join_date": teacher.join_date,
            "status": teacher.status,
        })

    return JsonResponse({
        "total_teachers": len(teacher_list),
        "teachers": teacher_list
    })

@role_required("admin")
def teacher_details(request, username):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    teacher = get_object_or_404(
        Teacher,
        user__username=username,
        user__userprofile__role="teacher",
        user__userprofile__status="approved"
    )

    return JsonResponse({
        "username": teacher.user.username,
        "full_name": teacher.full_name,
        "email": teacher.email,
        "phone": teacher.phone,
        "date_of_birth": teacher.date_of_birth,
        "gender": teacher.gender,
        "employee_id": teacher.employee_id,
        "department": teacher.department,
        "designation": teacher.designation,
        "qualification": teacher.qualification,
        "experience": teacher.experience,
        "join_date": teacher.join_date,
        "status": teacher.status,
    })
@role_required("admin")
def update_teacher(request, username):
    if request.method != "PUT":
        return JsonResponse(
            {"error": "Only PUT method is allowed"},
            status=405
        )

    teacher = get_object_or_404(
        Teacher,
        user__username=username,
        user__userprofile__role="teacher"
    )

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse(
            {"error": "Invalid JSON data"},
            status=400
        )

    allowed_fields = [
        "full_name",
        "email",
        "phone",
        "date_of_birth",
        "gender",
        "employee_id",
        "department",
        "designation",
        "qualification",
        "experience",
        "join_date",
        "status",
    ]
    updates = {key: value for key, value in data.items() if key in allowed_fields}

    if "gender" in updates and updates["gender"] not in dict(Teacher.GENDER_CHOICES):
        return JsonResponse({"error": "Invalid gender"}, status=400)

    if "status" in updates and updates["status"] not in dict(Teacher.STATUS_CHOICES):
        return JsonResponse({"error": "Invalid status"}, status=400)

    if "experience" in updates:
        try:
            updates["experience"] = int(updates["experience"])
            if updates["experience"] < 0:
                raise ValueError
        except (TypeError, ValueError):
            return JsonResponse(
                {"error": "Experience must be a non-negative integer"},
                status=400
            )

    for field_name in ("date_of_birth", "join_date"):
        if field_name in updates and updates[field_name] in ("", None):
            updates[field_name] = None
        elif field_name in updates:
            try:
                updates[field_name] = date.fromisoformat(updates[field_name])
            except (TypeError, ValueError):
                return JsonResponse(
                    {"error": f"{field_name} must use YYYY-MM-DD format"},
                    status=400
                )

    if "employee_id" in updates:
        employee_id = updates["employee_id"] or None
        if Teacher.objects.filter(employee_id=employee_id).exclude(pk=teacher.pk).exists():
            return JsonResponse(
                {"error": "This employee ID already exists"},
                status=400
            )
        updates["employee_id"] = employee_id

    with transaction.atomic():
        for field_name in allowed_fields:
            if field_name in updates:
                setattr(teacher, field_name, updates[field_name])
        teacher.save()

        if "email" in updates:
            teacher.user.email = updates["email"]
            teacher.user.save(update_fields=["email"])

    return JsonResponse({
        "success": True,
        "message": "Teacher updated successfully",
        "username": teacher.user.username,
    })

@role_required("admin")
def delete_teacher(request, username):
    if request.method != "DELETE":
        return JsonResponse(
            {"error": "Only DELETE method is allowed"},
            status=405
        )

    teacher = get_object_or_404(
        Teacher,
        user__username=username,
        user__userprofile__role="teacher"
    )

    username = teacher.user.username
    if teacher.status != "inactive":
        teacher.status = "inactive"
        teacher.save(update_fields=["status"])

    return JsonResponse({
        "success": True,
        "message": "Teacher deactivated successfully",
        "username": username
    })


@role_required("teacher")
def change_teacher_password(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    try:
        profile = request.user.userprofile
    except UserProfile.DoesNotExist:
        return JsonResponse({"error": "Teacher profile not found"}, status=403)
    if profile.role != "teacher" or profile.status != "approved":
        return JsonResponse({"error": "Permission denied"}, status=403)

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON data"}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "JSON data must be an object"}, status=400)

    password_fields = (
        "current_password",
        "new_password",
        "confirm_password",
    )
    for field_name in password_fields:
        if field_name not in data:
            return JsonResponse(
                {"error": f"{field_name} is required"},
                status=400
            )
        value = data[field_name]
        if not isinstance(value, str):
            return JsonResponse(
                {"error": f"{field_name} must be a string"},
                status=400
            )
        if not value:
            return JsonResponse(
                {"error": f"{field_name} is required"},
                status=400
            )

    current_password = data["current_password"]
    new_password = data["new_password"]
    if not request.user.check_password(current_password):
        return JsonResponse({"error": "Current password is incorrect"}, status=400)
    if new_password != data["confirm_password"]:
        return JsonResponse({"error": "New passwords do not match"}, status=400)

    try:
        validate_password(new_password, user=request.user)
    except ValidationError as error:
        return JsonResponse(
            {"error": f"New password is invalid: {' '.join(error.messages)}"},
            status=400
        )

    request.user.set_password(new_password)
    request.user.save(update_fields=["password"])
    update_session_auth_hash(request, request.user)

    return JsonResponse({
        "success": True,
        "message": "Password changed successfully",
    })


@role_required("admin")
def approve_teacher(request, username):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    try:
        profile = UserProfile.objects.get(
            user__username=username,
            role="teacher",
            status="pending"
        )
    except UserProfile.DoesNotExist:
        return JsonResponse(
            {"error": "Pending teacher not found"},
            status=404
        )

    profile.status = "approved"
    profile.save()

    return JsonResponse({
        "success": True,
        "message": "Teacher approved successfully"
    })
def test_approve_teacher(request):
    return HttpResponse("""
        <h2>Approve Teacher Test</h2>

        <input id="username" placeholder="Enter teacher username">
        <button onclick="approveTeacher()">Approve</button>

        <pre id="result"></pre>

        <script>
        async function approveTeacher() {
            const username = document.getElementById('username').value.trim();

            if (!username) {
                alert('Please enter username');
                return;
            }

            const response = await fetch(
                '/admin/approve-teacher/' + encodeURIComponent(username) + '/',
                { method: 'POST' }
            );

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def reject_teacher(request, username):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    try:
        profile = UserProfile.objects.get(
            user__username=username,
            role="teacher",
            status="pending"
        )
    except UserProfile.DoesNotExist:
        return JsonResponse(
            {"error": "Pending teacher not found"},
            status=404
        )

    profile.status = "rejected"
    profile.save()

    return JsonResponse({
        "success": True,
        "message": "Teacher rejected successfully"
    })
def test_reject_teacher(request):
    return HttpResponse("""
        <h2>Reject Teacher Test</h2>

        <input id="username" placeholder="Teacher Username">

        <button onclick="rejectTeacher()">Reject</button>

        <pre id="result"></pre>

        <script>
        async function rejectTeacher() {
            const username = document.getElementById('username').value;

            const response = await fetch(
                `/admin/reject-teacher/${encodeURIComponent(username)}/`,
                { method: 'POST' }
            );

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)

def test_update_teacher(request):
    return HttpResponse("""
        <h2>Update Teacher Test</h2>

        <input id="username" placeholder="Teacher Username">

        <textarea id="data" rows="8" cols="50">
{"phone": "01712345678", "designation": "Senior Lecturer"}
        </textarea>

        <br><br>
        <button onclick="updateTeacher()">Update Teacher</button>

        <pre id="result"></pre>

        <script>
        async function updateTeacher() {
            const username = document.getElementById('username').value.trim();

            try {
                const data = JSON.parse(
                    document.getElementById('data').value
                );

                const response = await fetch(
                    '/admin/teachers/' + encodeURIComponent(username) + '/update/',
                    {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(data)
                    }
                );

                document.getElementById('result').textContent =
                    await response.text();

            } catch (error) {
                document.getElementById('result').textContent =
                    error.message;
            }
        }
        </script>
    """)
def test_delete_teacher(request):
    return HttpResponse("""
        <h2>Delete Teacher Test</h2>

        <input id="username" placeholder="Teacher Username">

        <br><br>

        <button onclick="deleteTeacher()">Delete Teacher</button>

        <pre id="result"></pre>

        <script>
        async function deleteTeacher() {
            const username = document.getElementById('username').value.trim();

            if (!username) {
                alert('Please enter username');
                return;
            }

            if (!confirm('Are you sure you want to delete this teacher?')) {
                return;
            }

            const response = await fetch(
                '/admin/teachers/' + encodeURIComponent(username) + '/delete/',
                { method: 'DELETE' }
            );

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def create_department(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"error": "Invalid JSON data"},
            status=400
        )

    if not isinstance(data, dict):
        return JsonResponse(
            {"error": "JSON data must be an object"},
            status=400
        )

    cleaned = {}
    for field in ("name", "code", "description", "head_of_department"):
        value = data.get(field, "")
        if not isinstance(value, str):
            return JsonResponse(
                {"error": f"{field} must be a string"},
                status=400
            )

        value = value.strip()
        if field == "code":
            value = value.upper()
        max_length = Department._meta.get_field(field).max_length
        if max_length and len(value) > max_length:
            return JsonResponse(
                {"error": f"{field} must be {max_length} characters or fewer"},
                status=400
            )
        cleaned[field] = value

    name = cleaned["name"]
    code = cleaned["code"]
    description = cleaned["description"]
    head_of_department = cleaned["head_of_department"]

    if not name or not code:
        return JsonResponse(
            {"error": "Department name and code are required"},
            status=400
        )

    status = data.get("status", "active")
    if not isinstance(status, str):
        return JsonResponse({"error": "status must be a string"}, status=400)
    status = status.strip().lower()
    status_max_length = Department._meta.get_field("status").max_length
    if len(status) > status_max_length:
        return JsonResponse(
            {"error": f"status must be {status_max_length} characters or fewer"},
            status=400
        )
    if status not in dict(Department._meta.get_field("status").choices):
        return JsonResponse(
            {"error": "Status must be active or inactive"},
            status=400
        )

    if Department.objects.filter(name__iexact=name).exists():
        return JsonResponse(
            {"error": "Department name already exists"},
            status=400
        )

    if Department.objects.filter(code__iexact=code).exists():
        return JsonResponse(
            {"error": "Department code already exists"},
            status=400
        )

    department = Department.objects.create(
        name=name,
        code=code,
        description=description,
        head_of_department=head_of_department,
        status=status,
    )

    return JsonResponse({
        "success": True,
        "message": "Department created successfully",
        "department": {
            "id": department.id,
            "name": department.name,
            "code": department.code,
            "description": department.description,
            "head_of_department": department.head_of_department,
            "status": department.status
        }
    }, status=201)
def test_create_department(request):
    return HttpResponse("""
        <h2>Create Department Test</h2>

        <input id="name" placeholder="Department Name"><br><br>

        <input id="code" placeholder="Department Code"><br><br>

        <textarea id="description" placeholder="Description"></textarea><br><br>

        <input id="head" placeholder="Head of Department"><br><br>

        <button onclick="createDepartment()">Add Department</button>

        <pre id="result"></pre>

        <script>
        async function createDepartment() {
            const data = {
                name: document.getElementById('name').value,
                code: document.getElementById('code').value,
                description: document.getElementById('description').value,
                head_of_department: document.getElementById('head').value
            };

            const response = await fetch('/admin/departments/create/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def all_departments(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    departments = Department.objects.all().order_by("name")

    department_list = []

    for department in departments:
        department_list.append({
            "id": department.id,
            "name": department.name,
            "code": department.code,
            "description": department.description,
            "head_of_department": department.head_of_department,
            "status": department.status,
            "created_at": department.created_at
        })

    return JsonResponse({
        "success": True,
        "total_departments": departments.count(),
        "departments": department_list
    })


def _course_error(field, message, status=400):
    payload = {"error": message}
    if field:
        payload["field"] = field
    return JsonResponse(payload, status=status)


def _parse_course_json(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, _course_error(None, "Invalid JSON data")

    if not isinstance(data, dict):
        return None, _course_error(None, "JSON data must be an object")

    return data, None


def _validate_course_data(data, partial=False):
    allowed_fields = {
        "course_code",
        "title",
        "credits",
        "semester",
        "department_id",
        "description",
        "instructor_name",
        "instructor_email",
        "assigned_teacher_id",
    }
    required_fields = {
        "course_code",
        "title",
        "credits",
        "semester",
        "department_id",
    }
    string_fields = {
        "course_code",
        "title",
        "description",
        "instructor_name",
        "instructor_email",
    }

    unknown_fields = set(data) - allowed_fields
    if unknown_fields:
        field = sorted(unknown_fields)[0]
        return None, _course_error(field, "Unsupported field")

    if partial and not data:
        return None, _course_error(None, "At least one field must be provided")
    if (
        not partial
        and "assigned_teacher_id" not in data
        and not str(data.get("instructor_name", "")).strip()
    ):
        return None, _course_error("instructor_name", "This field is required")

    cleaned = {}
    field_order = (
        "course_code",
        "title",
        "credits",
        "semester",
        "department_id",
        "description",
        "instructor_name",
        "instructor_email",
        "assigned_teacher_id",
    )
    for field in field_order:
        if field not in data:
            if not partial and field in required_fields:
                return None, _course_error(field, "This field is required")
            if not partial and field in {"description", "instructor_email"}:
                cleaned[field] = ""
            continue

        value = data[field]
        if field in string_fields:
            if not isinstance(value, str):
                return None, _course_error(field, "Must be a string")

            value = value.strip()
            if field == "course_code":
                value = value.upper()

            if field in required_fields and not value:
                return None, _course_error(field, "This field cannot be empty")

            model_field = Course._meta.get_field(field)
            max_length = model_field.max_length
            if max_length and len(value) > max_length:
                return None, _course_error(
                    field,
                    f"Must be {max_length} characters or fewer",
                )

            if field == "instructor_email":
                try:
                    value = model_field.clean(value, None)
                except ValidationError:
                    return None, _course_error(field, "Enter a valid email address")

            cleaned[field] = value
            continue

        if field in {"credits", "semester", "department_id", "assigned_teacher_id"}:
            if field == "assigned_teacher_id" and value is None:
                cleaned[field] = None
                continue
            if isinstance(value, bool) or not isinstance(value, int):
                return None, _course_error(field, "Must be an integer")
            if value <= 0:
                return None, _course_error(field, "Must be a positive integer")
            if field in {"credits", "semester"}:
                try:
                    value = Course._meta.get_field(field).clean(value, None)
                except ValidationError:
                    return None, _course_error(
                        field,
                        "Must be a valid positive integer",
                    )
            cleaned[field] = value

    return cleaned, None


def _serialize_course(course):
    return {
        "id": course.id,
        "course_code": course.course_code,
        "title": course.title,
        "credits": course.credits,
        "semester": course.semester,
        "department_id": course.department_id,
        "department_name": course.department.name,
        "department_code": course.department.code,
        "description": course.description,
        "instructor_name": course.instructor_name,
        "instructor_email": course.instructor_email,
        "assigned_teacher_id": course.assigned_teacher_id,
    }


def _get_assignable_teacher(teacher_id):
    if teacher_id is None:
        return None, None

    try:
        teacher = Teacher.objects.select_related(
            "user",
            "user__userprofile",
        ).get(
            id=teacher_id,
            status="active",
            user__is_active=True,
            user__userprofile__role="teacher",
            user__userprofile__status="approved",
        )
    except Teacher.DoesNotExist:
        return None, _course_error(
            "assigned_teacher_id",
            "Select an existing active and approved teacher",
        )
    return teacher, None


def _get_active_course_department(department_id):
    try:
        return Department.objects.get(id=department_id, status="active"), None
    except Department.DoesNotExist:
        return None, _course_error(
            "department_id",
            "Select an existing active department",
        )


@role_required("admin")
@ensure_csrf_cookie
def all_courses(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    courses = Course.objects.select_related(
        "department"
    ).all().order_by("course_code")

    course_list = [_serialize_course(course) for course in courses]

    return JsonResponse({
        "success": True,
        "total_courses": courses.count(),
        "courses": course_list
    })


@role_required("admin")
def course_details(request, course_id):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    try:
        course = Course.objects.select_related(
            "department"
        ).get(id=course_id)

    except Course.DoesNotExist:
        return JsonResponse(
            {"error": "Course not found"},
            status=404
        )

    return JsonResponse({
        "success": True,
        "course": _serialize_course(course),
    })


@role_required("admin")
def update_course(request, course_id):
    if request.method != "PUT":
        return JsonResponse(
            {"error": "Only PUT method is allowed"},
            status=405
        )

    course = get_object_or_404(
        Course.objects.select_related("department"),
        id=course_id,
    )
    data, error = _parse_course_json(request)
    if error:
        return error

    cleaned, error = _validate_course_data(data, partial=True)
    if error:
        return error

    if "course_code" in cleaned and Course.objects.filter(
        course_code=cleaned["course_code"]
    ).exclude(id=course_id).exists():
        return _course_error("course_code", "Course code already exists")

    department = None
    if "department_id" in cleaned:
        department, error = _get_active_course_department(
            cleaned["department_id"]
        )
        if error:
            return error

    assigned_teacher = course.assigned_teacher
    if "assigned_teacher_id" in cleaned:
        assigned_teacher, error = _get_assignable_teacher(
            cleaned["assigned_teacher_id"]
        )
        if error:
            return error

    for field in (
        "course_code",
        "title",
        "credits",
        "semester",
        "description",
        "instructor_name",
        "instructor_email",
    ):
        if field in cleaned:
            setattr(course, field, cleaned[field])
    if department is not None:
        course.department = department
    if "assigned_teacher_id" in cleaned:
        course.assigned_teacher = assigned_teacher
        if assigned_teacher is not None:
            course.instructor_name = assigned_teacher.full_name
            course.instructor_email = assigned_teacher.email
        else:
            course.instructor_name = ""
            course.instructor_email = ""

    try:
        with transaction.atomic():
            course.save()
    except IntegrityError:
        return _course_error("course_code", "Course code already exists")

    return JsonResponse({
        "success": True,
        "message": "Course updated successfully",
        "course": _serialize_course(course),
    })


@role_required("admin")
def delete_course(request, course_id):
    if request.method != "DELETE":
        return JsonResponse(
            {"error": "Only DELETE method is allowed"},
            status=405
        )

    course = get_object_or_404(Course, id=course_id)

    course_code = course.course_code
    course_title = course.title

    course.delete()

    return JsonResponse({
        "success": True,
        "message": "Course deleted successfully",
        "deleted_course": {
            "course_code": course_code,
            "title": course_title
        }
    })


@role_required("admin")
@ensure_csrf_cookie
def course_students(request, course_id):
    if request.method not in {"GET", "POST"}:
        return JsonResponse(
            {"error": "Only GET and POST methods are allowed"},
            status=405,
        )

    if request.method == "GET":
        course = get_object_or_404(Course, id=course_id)
        enrollments = Enrollment.objects.filter(
            course=course
        ).select_related("student").order_by(
            "student__name",
            "student__student_id",
        )
        students = [
            {
                "student_id": enrollment.student.student_id,
                "name": enrollment.student.name,
                "email": enrollment.student.email,
                "phone": enrollment.student.phone,
                "department": enrollment.student.department,
                "semester": enrollment.student.semester,
                "status": enrollment.student.status,
            }
            for enrollment in enrollments
        ]
        return JsonResponse({
            "success": True,
            "course_id": course.id,
            "total_students": len(students),
            "students": students,
        })

    with transaction.atomic():
        course = get_object_or_404(
            Course.objects.select_for_update(),
            id=course_id,
        )
        data, error = _parse_course_json(request)
        if error:
            return error

        if set(data) != {"student_ids"}:
            return JsonResponse(
                {"success": False, "error": "Provide only the student_ids field."},
                status=400,
            )

        requested_ids = data["student_ids"]
        if not isinstance(requested_ids, list) or not requested_ids:
            return JsonResponse(
                {"success": False, "error": "student_ids must be a non-empty list."},
                status=400,
            )

        student_ids = []
        seen_ids = set()
        for student_id in requested_ids:
            if not isinstance(student_id, str) or not student_id.strip():
                return JsonResponse(
                    {
                        "success": False,
                        "error": "Each student ID must be a non-empty string.",
                    },
                    status=400,
                )
            normalized_id = student_id.strip()
            if normalized_id not in seen_ids:
                student_ids.append(normalized_id)
                seen_ids.add(normalized_id)

        students_by_id = {
            student.student_id: student
            for student in Student.objects.select_for_update().filter(
                student_id__in=student_ids
            ).order_by("student_id")
        }
        for student_id in student_ids:
            if student_id not in students_by_id:
                return JsonResponse(
                    {
                        "success": False,
                        "error": "Student not found.",
                        "student_id": student_id,
                    },
                    status=404,
                )

        assigned_student_ids = []
        already_enrolled_student_ids = []
        for student_id in student_ids:
            _, created = Enrollment.objects.get_or_create(
                course=course,
                student=students_by_id[student_id],
            )
            if created:
                assigned_student_ids.append(student_id)
            else:
                already_enrolled_student_ids.append(student_id)

    return JsonResponse({
        "success": True,
        "assigned_student_ids": assigned_student_ids,
        "already_enrolled_student_ids": already_enrolled_student_ids,
    })


@role_required("admin")
def remove_course_student(request, course_id, student_id):
    if request.method != "DELETE":
        return JsonResponse(
            {"error": "Only DELETE method is allowed"},
            status=405,
        )

    with transaction.atomic():
        course = get_object_or_404(
            Course.objects.select_for_update(),
            id=course_id,
        )
        student = get_object_or_404(
            Student.objects.select_for_update(),
            student_id=student_id,
        )
        deleted_count, _ = Enrollment.objects.filter(
            course=course,
            student=student,
        ).delete()

    if not deleted_count:
        return JsonResponse(
            {"success": False, "error": "Student is not enrolled in this course."},
            status=404,
        )

    return JsonResponse({
        "success": True,
        "message": "Student removed from course successfully.",
        "student_id": student.student_id,
    })


_SCHEDULE_DAYS = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


def _schedule_error(message, status=400, field=None, conflict=None, schedule_id=None):
    payload = {"success": False, "error": message}
    if field:
        payload["field"] = field
    if conflict:
        payload["conflict"] = conflict
    if schedule_id is not None:
        payload["conflicting_schedule_id"] = schedule_id
    return JsonResponse(payload, status=status)


def _parse_schedule_json(request):
    try:
        data = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, _schedule_error("Invalid JSON data")
    if not isinstance(data, dict):
        return None, _schedule_error("JSON body must be an object")

    allowed_fields = {
        "course",
        "course_id",
        "day",
        "start_time",
        "end_time",
        "room",
    }
    unknown_fields = sorted(set(data) - allowed_fields)
    if unknown_fields:
        field = unknown_fields[0]
        return None, _schedule_error(
            f"Unsupported schedule field: {field}",
            field=field,
        )
    if "course" in data and "course_id" in data:
        return None, _schedule_error(
            "Provide either course or course_id, not both",
            field="course_id",
        )
    return data, None


def _positive_schedule_course_id(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, str):
        value = value.strip()
        if not value:
            return None
    try:
        course_id = int(value)
    except (TypeError, ValueError):
        return None
    return course_id if course_id > 0 else None


def _parse_schedule_time(value, field):
    if isinstance(value, time):
        parsed = value
    elif isinstance(value, str):
        parsed = parse_time(value.strip())
    else:
        parsed = None

    if parsed is None or parsed.tzinfo is not None:
        return None, _schedule_error(
            f"{field} must be a valid time in HH:MM or HH:MM:SS format",
            field=field,
        )
    return parsed, None


def _validate_schedule_data(data, schedule=None):
    course_key_present = "course_id" in data or "course" in data
    if schedule is None:
        required_fields = ("day", "start_time", "end_time", "room")
        for field in required_fields:
            if field not in data:
                return None, _schedule_error(
                    f"{field} is required",
                    field=field,
                )
        if not course_key_present:
            return None, _schedule_error(
                "course_id is required",
                field="course_id",
            )
    elif not data:
        return None, _schedule_error("Provide at least one schedule field")

    raw_course_id = (
        data.get("course_id", data.get("course"))
        if course_key_present
        else schedule.course_id
    )
    course_id = _positive_schedule_course_id(raw_course_id)
    if course_id is None:
        return None, _schedule_error(
            "course_id must be a positive integer",
            field="course_id",
        )

    raw_day = data.get("day", schedule.day if schedule else None)
    if not isinstance(raw_day, str) or raw_day.strip().title() not in _SCHEDULE_DAYS:
        return None, _schedule_error(
            "day must be one of Monday through Sunday",
            field="day",
        )
    day = raw_day.strip().title()

    start_time, error = _parse_schedule_time(
        data.get("start_time", schedule.start_time if schedule else None),
        "start_time",
    )
    if error:
        return None, error
    end_time, error = _parse_schedule_time(
        data.get("end_time", schedule.end_time if schedule else None),
        "end_time",
    )
    if error:
        return None, error
    if start_time >= end_time:
        return None, _schedule_error(
            "start_time must be earlier than end_time",
            field="end_time",
        )

    room = data.get("room", schedule.room if schedule else None)
    if not isinstance(room, str) or not room.strip():
        return None, _schedule_error(
            "room is required and cannot be empty",
            field="room",
        )
    room = room.strip()
    if len(room) > 30:
        return None, _schedule_error(
            "room must be 30 characters or fewer",
            field="room",
        )

    return {
        "course_id": course_id,
        "day": day,
        "start_time": start_time,
        "end_time": end_time,
        "room": room,
    }, None


def _active_schedule_course(course_id):
    try:
        course = Course.objects.select_related("assigned_teacher").get(pk=course_id)
    except Course.DoesNotExist:
        return None, None, _schedule_error(
            "Course not found",
            status=404,
            field="course_id",
        )

    if course.assigned_teacher_id is None:
        return None, None, _schedule_error(
            "Course must have an assigned active Teacher",
            field="course_id",
        )

    teacher, error = _get_assignable_teacher(course.assigned_teacher_id)
    if error:
        return None, None, _schedule_error(
            "Course must have an assigned active and approved Teacher",
            field="course_id",
        )
    course.assigned_teacher = teacher
    return course, teacher, None


def _schedule_conflict_error(
    course,
    teacher,
    day,
    start_time,
    end_time,
    room,
    exclude_schedule_id=None,
):
    conflicts = ClassSchedule.objects.filter(
        day__iexact=day,
        start_time__lt=end_time,
        end_time__gt=start_time,
    )
    if exclude_schedule_id is not None:
        conflicts = conflicts.exclude(pk=exclude_schedule_id)

    conflict_types = (
        (
            "course",
            "course_id",
            conflicts.filter(course_id=course.id),
            "Course already has an overlapping schedule on this day",
        ),
        (
            "teacher",
            "teacher",
            conflicts.filter(course__assigned_teacher_id=teacher.id),
            "Assigned Teacher already has an overlapping schedule on this day",
        ),
        (
            "room",
            "room",
            conflicts.filter(room__iexact=room),
            "Room already has an overlapping schedule on this day",
        ),
    )
    for conflict_type, field, query, message in conflict_types:
        conflict = query.order_by("start_time", "id").first()
        if conflict:
            return _schedule_error(
                message,
                status=409,
                field=field,
                conflict=conflict_type,
                schedule_id=conflict.id,
            )
    return None


def _serialize_class_schedule(schedule):
    teacher = schedule.course.assigned_teacher
    return {
        "id": schedule.id,
        "course_id": schedule.course_id,
        "course_code": schedule.course.course_code,
        "course_title": schedule.course.title,
        "teacher_id": teacher.id if teacher else None,
        "teacher_name": teacher.full_name if teacher else None,
        "teacher_employee_id": teacher.employee_id if teacher else None,
        "day": schedule.day,
        "start_time": schedule.start_time.strftime("%H:%M"),
        "end_time": schedule.end_time.strftime("%H:%M"),
        "room": schedule.room,
    }


def _schedule_filter_id(request, parameter):
    if parameter not in request.GET:
        return None, None
    value = request.GET.get(parameter, "").strip()
    parsed = _positive_schedule_course_id(value)
    if parsed is None:
        return None, _schedule_error(
            f"{parameter} must be a positive integer",
            field=parameter,
        )
    return parsed, None


@role_required("admin")
@ensure_csrf_cookie
def admin_schedules(request):
    if request.method != "GET":
        return _schedule_error("Only GET method is allowed", status=405)

    course_id, error = _schedule_filter_id(request, "course")
    if error:
        return error
    teacher_id, error = _schedule_filter_id(request, "teacher")
    if error:
        return error

    day = request.GET.get("day")
    if day is not None:
        if not isinstance(day, str) or day.strip().title() not in _SCHEDULE_DAYS:
            return _schedule_error(
                "day must be one of Monday through Sunday",
                field="day",
            )
        day = day.strip().title()

    schedules = ClassSchedule.objects.select_related(
        "course",
        "course__assigned_teacher",
    )
    if course_id is not None:
        schedules = schedules.filter(course_id=course_id)
    if teacher_id is not None:
        schedules = schedules.filter(course__assigned_teacher_id=teacher_id)
    if day is not None:
        schedules = schedules.filter(day__iexact=day)

    day_order = {name: index for index, name in enumerate(_SCHEDULE_DAYS)}
    schedules = sorted(
        schedules,
        key=lambda schedule: (
            day_order.get(schedule.day.title(), len(_SCHEDULE_DAYS)),
            schedule.start_time,
            schedule.id,
        ),
    )
    serialized_schedules = [
        _serialize_class_schedule(schedule) for schedule in schedules
    ]
    return JsonResponse({
        "success": True,
        "total_schedules": len(serialized_schedules),
        "schedules": serialized_schedules,
    })


@role_required("admin")
def admin_schedule_create(request):
    if request.method != "POST":
        return _schedule_error("Only POST method is allowed", status=405)

    data, error = _parse_schedule_json(request)
    if error:
        return error
    values, error = _validate_schedule_data(data)
    if error:
        return error

    with transaction.atomic():
        course, teacher, error = _active_schedule_course(values["course_id"])
        if error:
            return error
        error = _schedule_conflict_error(
            course,
            teacher,
            values["day"],
            values["start_time"],
            values["end_time"],
            values["room"],
        )
        if error:
            return error
        schedule = ClassSchedule.objects.create(
            course=course,
            day=values["day"],
            start_time=values["start_time"],
            end_time=values["end_time"],
            room=values["room"],
        )
        schedule = ClassSchedule.objects.select_related(
            "course",
            "course__assigned_teacher",
        ).get(pk=schedule.pk)

    return JsonResponse({
        "success": True,
        "message": "Class schedule created successfully",
        "schedule": _serialize_class_schedule(schedule),
    }, status=201)


@role_required("admin")
def admin_schedule_update(request, schedule_id):
    if request.method != "PUT":
        return _schedule_error("Only PUT method is allowed", status=405)

    data, error = _parse_schedule_json(request)
    if error:
        return error

    with transaction.atomic():
        try:
            schedule = ClassSchedule.objects.select_for_update().select_related(
                "course",
                "course__assigned_teacher",
            ).get(pk=schedule_id)
        except ClassSchedule.DoesNotExist:
            return _schedule_error("Schedule not found", status=404)

        values, error = _validate_schedule_data(data, schedule)
        if error:
            return error
        course, teacher, error = _active_schedule_course(values["course_id"])
        if error:
            return error
        error = _schedule_conflict_error(
            course,
            teacher,
            values["day"],
            values["start_time"],
            values["end_time"],
            values["room"],
            exclude_schedule_id=schedule.id,
        )
        if error:
            return error

        schedule.course = course
        schedule.day = values["day"]
        schedule.start_time = values["start_time"]
        schedule.end_time = values["end_time"]
        schedule.room = values["room"]
        schedule.save(
            update_fields=(
                "course",
                "day",
                "start_time",
                "end_time",
                "room",
            )
        )
        schedule = ClassSchedule.objects.select_related(
            "course",
            "course__assigned_teacher",
        ).get(pk=schedule.pk)

    return JsonResponse({
        "success": True,
        "message": "Class schedule updated successfully",
        "schedule": _serialize_class_schedule(schedule),
    })


@role_required("admin")
def admin_schedule_delete(request, schedule_id):
    if request.method != "DELETE":
        return _schedule_error("Only DELETE method is allowed", status=405)

    with transaction.atomic():
        try:
            schedule = ClassSchedule.objects.select_for_update().get(pk=schedule_id)
        except ClassSchedule.DoesNotExist:
            return _schedule_error("Schedule not found", status=404)
        schedule.delete()

    return JsonResponse({
        "success": True,
        "message": "Class schedule deleted successfully",
        "schedule_id": schedule_id,
    })


def test_all_departments(request):
    return HttpResponse("""
        <h2>All Departments Test</h2>

        <button onclick="loadDepartments()">Load Departments</button>

        <pre id="result"></pre>

        <script>
        async function loadDepartments() {
            const response = await fetch('/admin/departments/');

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def department_details(request, department_id):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    department = get_object_or_404(
        Department,
        id=department_id
    )

    return JsonResponse({
        "success": True,
        "department": {
            "id": department.id,
            "name": department.name,
            "code": department.code,
            "description": department.description,
            "head_of_department": department.head_of_department,
            "status": department.status,
            "created_at": department.created_at
        }
    })
def test_department_details(request):
    return HttpResponse("""
        <h2>Department Details Test</h2>

        <input id="department_id" placeholder="Department ID">

        <button onclick="loadDepartment()">Get Details</button>

        <pre id="result"></pre>

        <script>
        async function loadDepartment() {
            const id = document.getElementById('department_id').value;

            const response = await fetch(
                `/admin/departments/${id}/`
            );

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def update_department(request, department_id):
    if request.method != "PUT":
        return JsonResponse(
            {"error": "Only PUT method is allowed"},
            status=405
        )

    department = get_object_or_404(
        Department,
        id=department_id
    )

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"error": "Invalid JSON data"},
            status=400
        )

    if not isinstance(data, dict):
        return JsonResponse(
            {"error": "JSON data must be an object"},
            status=400
        )

    updates = {}
    for field in ("name", "code", "description", "head_of_department", "status"):
        if field not in data:
            continue
        if not isinstance(data[field], str):
            return JsonResponse(
                {"error": f"{field} must be a string"},
                status=400
            )
        value = data[field].strip()
        if field == "code":
            value = value.upper()
        elif field == "status":
            value = value.lower()

        max_length = Department._meta.get_field(field).max_length
        if max_length and len(value) > max_length:
            return JsonResponse(
                {"error": f"{field} must be {max_length} characters or fewer"},
                status=400
            )
        updates[field] = value

    if "name" in updates:
        if not updates["name"]:
            return JsonResponse(
                {"error": "Department name cannot be empty"},
                status=400
            )

        if Department.objects.filter(
            name__iexact=updates["name"]
        ).exclude(id=department.id).exists():
            return JsonResponse(
                {"error": "Department name already exists"},
                status=400
            )

    if "code" in updates:
        if not updates["code"]:
            return JsonResponse(
                {"error": "Department code cannot be empty"},
                status=400
            )

        if Department.objects.filter(
            code__iexact=updates["code"]
        ).exclude(id=department.id).exists():
            return JsonResponse(
                {"error": "Department code already exists"},
                status=400
            )

    if "status" in updates:
        if updates["status"] not in dict(
            Department._meta.get_field("status").choices
        ):
            return JsonResponse(
                {"error": "Status must be active or inactive"},
                status=400
            )

    for field, value in updates.items():
        setattr(department, field, value)

    department.save()

    return JsonResponse({
        "success": True,
        "message": "Department updated successfully",
        "department": {
            "id": department.id,
            "name": department.name,
            "code": department.code,
            "description": department.description,
            "head_of_department": department.head_of_department,
            "status": department.status
        }
    })
def test_update_department(request):
    return HttpResponse("""
        <h2>Update Department Test</h2>

        <input id="department_id" placeholder="Department ID"><br><br>

        <textarea id="data" rows="8" cols="40">{
    "name": "Computer Science and Engineering",
    "description": "Updated department description"
}</textarea><br><br>

        <button onclick="updateDepartment()">Update Department</button>

        <pre id="result"></pre>

        <script>
        async function updateDepartment() {
            const id = document.getElementById('department_id').value;

            try {
                const data = JSON.parse(
                    document.getElementById('data').value
                );

                const response = await fetch(
                    `/admin/departments/${id}/update/`,
                    {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(data)
                    }
                );

                document.getElementById('result').textContent =
                    await response.text();

            } catch (error) {
                document.getElementById('result').textContent =
                    error.message;
            }
        }
        </script>
    """)
@role_required("admin")
def delete_department(request, department_id):
    if request.method != "DELETE":
        return JsonResponse(
            {"error": "Only DELETE method is allowed"},
            status=405
        )

    department = get_object_or_404(
        Department,
        id=department_id
    )

    try:
        department.delete()
    except ProtectedError:
        return JsonResponse(
            {"error": "Department cannot be deleted because it has related courses"},
            status=400
        )

    return JsonResponse({
        "success": True,
        "message": "Department deleted successfully"
    })
def test_delete_department(request):
    return HttpResponse("""
        <h2>Delete Department Test</h2>

        <input id="department_id" placeholder="Department ID"><br><br>

        <button onclick="deleteDepartment()">Delete Department</button>

        <pre id="result"></pre>

        <script>
        async function deleteDepartment() {
            const id = document.getElementById('department_id').value;

            if (!confirm('Are you sure you want to delete this department?')) {
                return;
            }

            const response = await fetch(
                `/admin/departments/${id}/delete/`,
                {
                    method: 'DELETE'
                }
            );

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)
@role_required("admin")
def search_departments(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    departments = Department.objects.all()

    search = request.GET.get("search", "").strip()
    status = request.GET.get("status", "").strip().lower()

    if search:
        departments = departments.filter(
            Q(name__icontains=search) |
            Q(code__icontains=search) |
            Q(head_of_department__icontains=search)
        )

    if status:
        if status not in ["active", "inactive"]:
            return JsonResponse(
                {"error": "Invalid status"},
                status=400
            )

        departments = departments.filter(status=status)

    department_list = []

    for department in departments.order_by("name"):
        department_list.append({
            "id": department.id,
            "name": department.name,
            "code": department.code,
            "description": department.description,
            "head_of_department": department.head_of_department,
            "status": department.status,
            "created_at": department.created_at,
        })

    return JsonResponse({
        "success": True,
        "total_departments": len(department_list),
        "departments": department_list
    })
def test_search_departments(request):
    return HttpResponse("""
        <h2>Search Departments Test</h2>

        <input id="search" placeholder="Search name, code or HOD"><br><br>

        <select id="status">
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
        </select><br><br>

        <button onclick="searchDepartments()">Search</button>

        <pre id="result"></pre>

        <script>
        async function searchDepartments() {
            const search = document.getElementById('search').value;
            const status = document.getElementById('status').value;

            const params = new URLSearchParams();

            if (search) params.append('search', search);
            if (status) params.append('status', status);

            const response = await fetch(
                `/admin/departments/search/?${params.toString()}`
            );

            document.getElementById('result').textContent =
                await response.text();
        }
        </script>
    """)

@role_required("admin")
def create_course(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    data, error = _parse_course_json(request)
    if error:
        return error

    cleaned, error = _validate_course_data(data)
    if error:
        return error

    if Course.objects.filter(course_code=cleaned["course_code"]).exists():
        return _course_error("course_code", "Course code already exists")

    department, error = _get_active_course_department(
        cleaned["department_id"]
    )
    if error:
        return error

    assigned_teacher = None
    if "assigned_teacher_id" in cleaned:
        assigned_teacher, error = _get_assignable_teacher(
            cleaned["assigned_teacher_id"]
        )
        if error:
            return error
        if assigned_teacher is None:
            cleaned["instructor_name"] = ""
            cleaned["instructor_email"] = ""
        else:
            cleaned["instructor_name"] = assigned_teacher.full_name
            cleaned["instructor_email"] = assigned_teacher.email

    course = Course(
        course_code=cleaned["course_code"],
        title=cleaned["title"],
        credits=cleaned["credits"],
        semester=cleaned["semester"],
        department=department,
        description=cleaned["description"],
        instructor_name=cleaned.get("instructor_name", ""),
        instructor_email=cleaned.get("instructor_email", ""),
        assigned_teacher=assigned_teacher,
    )
    try:
        with transaction.atomic():
            course.save()
    except IntegrityError:
        return _course_error("course_code", "Course code already exists")

    return JsonResponse({
        "success": True,
        "message": "Course created successfully",
        "course": _serialize_course(course),
    }, status=201)

@ensure_csrf_cookie
def test_create_course(request):
    return HttpResponse("""
        <h2>Create Course Test</h2>

        <input id="course_code" placeholder="Course Code"><br><br>
        <input id="title" placeholder="Course Title"><br><br>
        <input id="credits" type="number" placeholder="Credits"><br><br>
        <input id="semester" type="number" placeholder="Semester"><br><br>
        <input id="department_id" type="number" placeholder="Department ID"><br><br>
        <textarea id="description" placeholder="Description"></textarea><br><br>
        <input id="instructor_name" placeholder="Instructor Name"><br><br>
        <input id="instructor_email" type="email" placeholder="Instructor Email"><br><br>

        <button onclick="createCourse()">Create Course</button>

        <pre id="result"></pre>

        <script>
            function getCsrfToken() {
                const cookie = document.cookie
                    .split(";")
                    .map(value => value.trim())
                    .find(value => value.startsWith("csrftoken="));
                return cookie ? decodeURIComponent(cookie.slice(10)) : "";
            }

            function createCourse() {
                const data = {
                    course_code: document.getElementById("course_code").value,
                    title: document.getElementById("title").value,
                    credits: Number(document.getElementById("credits").value),
                    semester: Number(document.getElementById("semester").value),
                    department_id: Number(document.getElementById("department_id").value),
                    description: document.getElementById("description").value,
                    instructor_name: document.getElementById("instructor_name").value,
                    instructor_email: document.getElementById("instructor_email").value
                };

                fetch("/admin/courses/create/", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "X-CSRFToken": getCsrfToken()
                    },
                    body: JSON.stringify(data)
                })
                .then(response => response.json())
                .then(result => {
                    document.getElementById("result").textContent =
                        JSON.stringify(result, null, 2);
                })
                .catch(error => {
                    document.getElementById("result").textContent = error;
                });
            }
        </script>
    """)

@ensure_csrf_cookie
def test_update_course(request):
    return HttpResponse("""
        <h2>Update Course Test</h2>

        <input id="course_id" type="number" placeholder="Course ID"><br><br>
        <textarea id="course_data" rows="12" cols="50">
{
    "title": "Advanced Data Structures",
    "credits": 3,
    "semester": 2
}
        </textarea><br><br>

        <button onclick="updateCourse()">Update Course</button>

        <pre id="result"></pre>

        <script>
            function getCsrfToken() {
                const cookie = document.cookie
                    .split(";")
                    .map(value => value.trim())
                    .find(value => value.startsWith("csrftoken="));
                return cookie ? decodeURIComponent(cookie.slice(10)) : "";
            }

            function updateCourse() {
                const courseId = document.getElementById("course_id").value;

                let data;

                try {
                    data = JSON.parse(
                        document.getElementById("course_data").value
                    );
                } catch (error) {
                    document.getElementById("result").textContent =
                        "Invalid JSON data";
                    return;
                }

                fetch(`/admin/courses/${courseId}/update/`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        "X-CSRFToken": getCsrfToken()
                    },
                    body: JSON.stringify(data)
                })
                .then(response => response.json())
                .then(result => {
                    document.getElementById("result").textContent =
                        JSON.stringify(result, null, 2);
                })
                .catch(error => {
                    document.getElementById("result").textContent = error;
                });
            }
        </script>
    """)

@ensure_csrf_cookie
def test_delete_course(request):
    return HttpResponse("""
        <h2>Delete Course Test</h2>

        <input id="course_id" type="number" placeholder="Course ID">
        <button onclick="deleteCourse()">Delete Course</button>

        <pre id="result"></pre>

        <script>
            function getCsrfToken() {
                const cookie = document.cookie
                    .split(";")
                    .map(value => value.trim())
                    .find(value => value.startsWith("csrftoken="));
                return cookie ? decodeURIComponent(cookie.slice(10)) : "";
            }

            async function deleteCourse() {
                const courseId = document.getElementById("course_id").value;

                const response = await fetch(
                    `/admin/courses/${courseId}/delete/`,
                    {
                        method: "DELETE",
                        headers: {
                            "X-CSRFToken": getCsrfToken()
                        }
                    }
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def search_courses(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    courses = Course.objects.select_related("department").all()

    search = request.GET.get("search", "").strip()
    department = request.GET.get("department", "").strip()
    semester = request.GET.get("semester", "").strip()

    department_id = None
    if department:
        if not department.isascii() or not department.isdecimal():
            return _course_error("department", "Must be a valid department ID")
        try:
            department_id = int(department)
        except ValueError:
            return _course_error("department", "Must be a valid department ID")
        if department_id <= 0 or not Department.objects.filter(
            id=department_id
        ).exists():
            return _course_error("department", "Department not found")

    semester_number = None
    if semester:
        if not semester.isascii() or not semester.isdecimal():
            return _course_error("semester", "Must be a positive integer")
        try:
            semester_number = int(semester)
        except ValueError:
            return _course_error("semester", "Must be a positive integer")
        if semester_number <= 0:
            return _course_error("semester", "Must be a positive integer")
        try:
            semester_number = Course._meta.get_field("semester").clean(
                semester_number,
                None,
            )
        except ValidationError:
            return _course_error("semester", "Must be a valid positive integer")

    if search:
        courses = courses.filter(
            Q(course_code__icontains=search) |
            Q(title__icontains=search) |
            Q(department__name__icontains=search) |
            Q(instructor_name__icontains=search)
        )

    if department_id is not None:
        courses = courses.filter(department__id=department_id)

    if semester_number is not None:
        courses = courses.filter(semester=semester_number)

    course_list = [
        _serialize_course(course)
        for course in courses.order_by("course_code")
    ]

    return JsonResponse({
        "success": True,
        "total_courses": len(course_list),
        "courses": course_list
    })
def test_search_courses(request):
    return HttpResponse("""
        <h2>Search & Filter Courses</h2>

        <input id="search" placeholder="Search course">
        <input id="department" type="number" placeholder="Department ID">
        <input id="semester" type="number" placeholder="Semester">

        <button onclick="searchCourses()">Search</button>

        <pre id="result"></pre>

        <script>
            async function searchCourses() {
                const search = document.getElementById("search").value;
                const department = document.getElementById("department").value;
                const semester = document.getElementById("semester").value;

                const params = new URLSearchParams();

                if (search) params.append("search", search);
                if (department) params.append("department", department);
                if (semester) params.append("semester", semester);

                const response = await fetch(
                    `/admin/courses/search/?${params.toString()}`
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)

def _notice_error(field, message, status=400):
    payload = {"error": message}
    if field:
        payload["field"] = field
    return JsonResponse(payload, status=status)


def _parse_notice_json(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, _notice_error(None, "Invalid JSON data")

    if not isinstance(data, dict):
        return None, _notice_error(None, "JSON data must be an object")

    return data, None


def _validate_notice_payload(data, partial=False):
    allowed_fields = {"title", "message"}
    unknown_fields = set(data) - allowed_fields
    if unknown_fields:
        field = sorted(unknown_fields)[0]
        return None, _notice_error(field, "Unsupported field")

    if partial and not data:
        return None, _notice_error(None, "At least one field is required")

    cleaned = {}
    for field in ("title", "message"):
        if field not in data:
            if not partial:
                return None, _notice_error(field, "This field is required")
            continue

        value = data[field]
        if not isinstance(value, str):
            return None, _notice_error(field, "Must be a string")

        value = value.strip()
        if not value:
            return None, _notice_error(field, "This field cannot be empty")

        if field == "title" and len(value) > Notice._meta.get_field(
            "title"
        ).max_length:
            return None, _notice_error(
                field,
                "Must be 200 characters or fewer",
            )

        cleaned[field] = value

    return cleaned, None


def _serialize_notice(notice):
    return {
        "id": notice.id,
        "title": notice.title,
        "message": notice.message,
        "created_by": notice.created_by.username,
        "created_at": notice.created_at,
        "updated_at": notice.updated_at,
    }


@role_required("admin")
def create_notice(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST method is allowed"},
            status=405
        )

    data, error = _parse_notice_json(request)
    if error:
        return error

    cleaned, error = _validate_notice_payload(data)
    if error:
        return error

    notice = Notice.objects.create(
        title=cleaned["title"],
        message=cleaned["message"],
        created_by=request.user
    )

    return JsonResponse({
        "success": True,
        "message": "Notice created successfully",
        "notice": _serialize_notice(notice),
    }, status=201)


@ensure_csrf_cookie
def test_create_notice(request):
    return HttpResponse("""
        <h2>Create Notice Test</h2>

        <input id="title" placeholder="Notice Title"><br><br>

        <textarea id="message" placeholder="Notice Message"></textarea>
        <br><br>

        <button onclick="createNotice()">Create Notice</button>

        <pre id="result"></pre>

        <script>
            function getCsrfToken() {
                const cookie = document.cookie
                    .split(";")
                    .map(value => value.trim())
                    .find(value => value.startsWith("csrftoken="));
                return cookie ? decodeURIComponent(cookie.slice(10)) : "";
            }

            async function createNotice() {
                const title = document.getElementById("title").value;
                const message = document.getElementById("message").value;

                const response = await fetch("/admin/notices/create/", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "X-CSRFToken": getCsrfToken()
                    },
                    body: JSON.stringify({title, message})
                });

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
@ensure_csrf_cookie
def all_notices(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    notices = Notice.objects.select_related(
        "created_by"
    ).all().order_by("-created_at")

    notice_list = [_serialize_notice(notice) for notice in notices]

    return JsonResponse({
        "success": True,
        "total_notices": len(notice_list),
        "notices": notice_list
    })
def test_all_notices(request):
    return HttpResponse("""
        <h2>All Notices Test</h2>

        <button onclick="loadNotices()">Load Notices</button>

        <pre id="result"></pre>

        <script>
            async function loadNotices() {
                const response = await fetch("/admin/notices/");
                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def notice_details(request, notice_id):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    try:
        notice = Notice.objects.select_related(
            "created_by"
        ).get(id=notice_id)
    except Notice.DoesNotExist:
        return JsonResponse(
            {"error": "Notice not found"},
            status=404
        )

    return JsonResponse({
        "success": True,
        "notice": _serialize_notice(notice),
    })
def test_notice_details(request):
    return HttpResponse("""
        <h2>Notice Details Test</h2>

        <input id="notice_id" type="number" placeholder="Notice ID">

        <button onclick="loadNotice()">View Notice</button>

        <pre id="result"></pre>

        <script>
            async function loadNotice() {
                const noticeId = document.getElementById("notice_id").value;

                const response = await fetch(
                    `/admin/notices/${noticeId}/`
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def update_notice(request, notice_id):
    if request.method != "PUT":
        return JsonResponse(
            {"error": "Only PUT method is allowed"},
            status=405
        )

    notice = get_object_or_404(Notice, id=notice_id)

    data, error = _parse_notice_json(request)
    if error:
        return error

    cleaned, error = _validate_notice_payload(data, partial=True)
    if error:
        return error

    for field, value in cleaned.items():
        setattr(notice, field, value)

    notice.save()

    return JsonResponse({
        "success": True,
        "message": "Notice updated successfully",
        "notice": _serialize_notice(notice),
    })


@ensure_csrf_cookie
def test_update_notice(request):
    return HttpResponse("""
        <h2>Update Notice Test</h2>

        <input id="notice_id" type="number" placeholder="Notice ID"><br><br>

        <input id="title" placeholder="New Title"><br><br>

        <textarea id="message" placeholder="New Message"></textarea>
        <br><br>

        <button onclick="updateNotice()">Update Notice</button>

        <pre id="result"></pre>

        <script>
            function getCsrfToken() {
                const cookie = document.cookie
                    .split(";")
                    .map(value => value.trim())
                    .find(value => value.startsWith("csrftoken="));
                return cookie ? decodeURIComponent(cookie.slice(10)) : "";
            }

            async function updateNotice() {
                const noticeId = document.getElementById("notice_id").value;
                const title = document.getElementById("title").value;
                const message = document.getElementById("message").value;

                const body = {};

                if (title) body.title = title;
                if (message) body.message = message;

                const response = await fetch(
                    `/admin/notices/${noticeId}/update/`,
                    {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/json",
                            "X-CSRFToken": getCsrfToken()
                        },
                        body: JSON.stringify(body)
                    }
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def delete_notice(request, notice_id):
    if request.method != "DELETE":
        return JsonResponse(
            {"error": "Only DELETE method is allowed"},
            status=405
        )

    notice = get_object_or_404(Notice, id=notice_id)

    notice_title = notice.title

    notice.delete()

    return JsonResponse({
        "success": True,
        "message": "Notice deleted successfully",
        "deleted_notice": {
            "id": notice_id,
            "title": notice_title
        }
    })
@ensure_csrf_cookie
def test_delete_notice(request):
    return HttpResponse("""
        <h2>Delete Notice Test</h2>

        <input id="notice_id" type="number" placeholder="Notice ID">

        <button onclick="deleteNotice()">Delete Notice</button>

        <pre id="result"></pre>

        <script>
            function getCsrfToken() {
                const cookie = document.cookie
                    .split(";")
                    .map(value => value.trim())
                    .find(value => value.startsWith("csrftoken="));
                return cookie ? decodeURIComponent(cookie.slice(10)) : "";
            }

            async function deleteNotice() {
                const noticeId = document.getElementById("notice_id").value;

                const response = await fetch(
                    `/admin/notices/${noticeId}/delete/`,
                    {
                        method: "DELETE",
                        headers: {
                            "X-CSRFToken": getCsrfToken()
                        }
                    }
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def search_notices(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    search = request.GET.get("search", "").strip()

    notices = Notice.objects.select_related(
        "created_by"
    ).all()

    if search:
        notices = notices.filter(
            Q(title__icontains=search) |
            Q(message__icontains=search)
        )

    notice_list = [
        _serialize_notice(notice)
        for notice in notices.order_by("-created_at")
    ]

    return JsonResponse({
        "success": True,
        "total_notices": len(notice_list),
        "notices": notice_list
    })
def test_search_notices(request):
    return HttpResponse("""
        <h2>Search Notices Test</h2>

        <input id="search" placeholder="Search by title or message">

        <button onclick="searchNotices()">Search</button>

        <pre id="result"></pre>

        <script>
            async function searchNotices() {
                const search = document.getElementById("search").value;

                const params = new URLSearchParams();

                if (search) {
                    params.append("search", search);
                }

                const response = await fetch(
                    `/admin/notices/search/?${params.toString()}`
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
def _percentage(numerator, denominator):
    return round(float(numerator * 100 / denominator), 2) if denominator else 0


def _published_result_summary(results_queryset):
    total_results = 0
    total_obtained = 0
    total_maximum = 0
    passed_results = 0

    for marks_obtained, total_marks in results_queryset.values_list(
        "marks_obtained",
        "total_marks",
    ).iterator():
        total_results += 1
        passed = total_marks > 0 and marks_obtained * 100 >= total_marks * 50
        if passed:
            passed_results += 1
        if total_marks > 0:
            total_obtained += marks_obtained
            total_maximum += total_marks

    return {
        "total_published_results": total_results,
        "average_score": _percentage(total_obtained, total_maximum),
        "pass_rate": _percentage(passed_results, total_results),
    }


def _published_result_analytics():
    total_results = 0
    total_obtained = 0
    total_maximum = 0
    passed_results = 0
    monthly_totals = {}

    published_results = Result.objects.filter(
        status="published",
    ).values_list(
        "exam_date",
        "marks_obtained",
        "total_marks",
    )
    for exam_date, marks_obtained, total_marks in published_results.iterator():
        total_results += 1

        passed = (
            total_marks > 0
            and marks_obtained * 100 >= total_marks * 50
        )
        if passed:
            passed_results += 1

        month = exam_date.strftime("%Y-%m")
        month_totals = monthly_totals.setdefault(
            month,
            {
                "total_results": 0,
                "total_obtained": 0,
                "total_maximum": 0,
                "passed_results": 0,
            },
        )
        month_totals["total_results"] += 1
        if total_marks > 0:
            total_obtained += marks_obtained
            total_maximum += total_marks
            month_totals["total_obtained"] += marks_obtained
            month_totals["total_maximum"] += total_marks
        month_totals["passed_results"] += int(passed)

    monthly_trend = []
    for month, values in sorted(monthly_totals.items()):
        monthly_trend.append({
            "month": month,
            "total_results": values["total_results"],
            "average_score": _percentage(
                values["total_obtained"],
                values["total_maximum"],
            ),
            "pass_rate": _percentage(
                values["passed_results"],
                values["total_results"],
            ),
        })

    return {
        "total_published_results": total_results,
        "average_score": _percentage(total_obtained, total_maximum),
        "pass_rate": _percentage(passed_results, total_results),
        "monthly_trend": monthly_trend,
    }


def _department_attendance_counts(department):
    return Attendance.objects.filter(course__department=department).aggregate(
        total_records=Count("id"),
        present=Count("id", filter=Q(status="present")),
    )


def _department_academic_metrics(department):
    total_students = Student.objects.filter(
        department=department.name
    ).count()

    total_teachers = Teacher.objects.filter(
        department=department.name,
        status="active",
        user__userprofile__status="approved"
    ).count()

    total_courses = Course.objects.filter(
        department=department
    ).count()

    attendance_counts = _department_attendance_counts(department)
    attendance = _percentage(
        attendance_counts["present"] or 0,
        attendance_counts["total_records"] or 0,
    )
    published_results = Result.objects.filter(
        course__department=department,
        status="published",
    )
    performance = _published_result_summary(published_results)

    has_academic_data = (
        attendance_counts["total_records"] > 0
        or performance["total_published_results"] > 0
    )

    return {
        "department": department.code,
        "department_name": department.name,
        "students": total_students,
        "faculty": total_teachers,
        "courses": total_courses,
        "attendance": attendance,
        "average_score": performance["average_score"],
        "pass_rate": performance["pass_rate"],
        "total_published_results": performance["total_published_results"],
        "status": "Has data" if has_academic_data else "No data",
    }


@role_required("admin")
def admin_dashboard(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    total_students = Student.objects.count()
    total_active_students = Student.objects.filter(
        status="active"
    ).count()

    total_teachers = UserProfile.objects.filter(
        role="teacher",
        status="approved"
    ).count()

    total_departments = Department.objects.count()

    total_courses = Course.objects.count()

    total_notices = Notice.objects.count()

    pending_teachers = UserProfile.objects.filter(
        role="teacher",
        status="pending"
    ).count()
    performance = _published_result_analytics()

    return JsonResponse({
        "success": True,
        "dashboard": {
            "total_students": total_students,
            "total_active_students": total_active_students,
            "total_teachers": total_teachers,
            "total_departments": total_departments,
            "total_courses": total_courses,
            "total_notices": total_notices,
            "pending_teachers": pending_teachers,
            "attendance_rate": None,
            "average_score": performance["average_score"],
            "pass_rate": performance["pass_rate"],
        }
    })
def test_admin_dashboard(request):
    return HttpResponse("""
        <h2>Admin Dashboard Test</h2>

        <button onclick="loadDashboard()">Load Dashboard</button>

        <pre id="result"></pre>

        <script>
            async function loadDashboard() {
                const response = await fetch("/admin/dashboard/");
                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def department_academic_summary(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    departments = Department.objects.all().order_by("code")
    summary = [
        _department_academic_metrics(department)
        for department in departments
    ]

    return JsonResponse({
        "success": True,
        "total_departments": len(summary),
        "summary": summary
    })
def test_department_summary(request):
    return HttpResponse("""
        <h2>Department Academic Summary Test</h2>

        <button onclick="loadSummary()">Load Summary</button>

        <pre id="result"></pre>

        <script>
            async function loadSummary() {
                const response = await fetch(
                    "/admin/reports/department-summary/"
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def test_teacher_records(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    teachers = Teacher.objects.select_related("user").all().values(
        "id",
        "user_id",
        "user__username",
        "user__email",
        "full_name",
        "department",
        "status"
    )

    return JsonResponse({
        "teachers": list(teachers)
    })
@role_required("admin")
def performance_trend(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    performance = _published_result_analytics()
    return JsonResponse({
        "success": True,
        "performance_trend": {
            "available": True,
            "message": "Published result analytics loaded successfully.",
            "data": performance,
        }
    })
def test_performance_trend(request):
    return HttpResponse("""
        <h2>Performance Trend Test</h2>

        <button onclick="loadTrend()">Load Data</button>

        <pre id="result"></pre>

        <script>
            async function loadTrend() {
                const response = await fetch(
                    "/admin/reports/performance-trend/"
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def admin_attendance(request):
    if request.method != "GET":
        return JsonResponse(
            {"success": False, "error": "Only GET method is allowed"},
            status=405,
        )

    records = Attendance.objects.select_related(
        "student",
        "course__department",
        "marked_by",
    )
    filters = (
        ("course", Course, "course_id", "Course"),
        ("student", Student, "student_id", "Student"),
        ("teacher", Teacher, "marked_by_id", "Teacher"),
    )
    for parameter, model, lookup, label in filters:
        value = request.GET.get(parameter)
        if value is None:
            continue
        if not value.isdecimal() or int(value) < 1:
            return JsonResponse(
                {"success": False, "error": f"{parameter} must be a positive integer"},
                status=400,
            )
        record_id = int(value)
        if not model.objects.filter(pk=record_id).exists():
            return JsonResponse(
                {"success": False, "error": f"{label} not found"},
                status=404,
            )
        records = records.filter(**{lookup: record_id})

    date_value = request.GET.get("date")
    if date_value is not None:
        try:
            attendance_date = date.fromisoformat(date_value)
        except ValueError:
            attendance_date = None
        if attendance_date is None or attendance_date.isoformat() != date_value:
            return JsonResponse(
                {"success": False, "error": "date must use YYYY-MM-DD format"},
                status=400,
            )
        records = records.filter(date=attendance_date)

    status_value = request.GET.get("status")
    if status_value is not None:
        valid_statuses = {status for status, _ in Attendance.STATUS_CHOICES}
        if status_value not in valid_statuses:
            return JsonResponse(
                {
                    "success": False,
                    "error": "status must be present, absent, or late",
                },
                status=400,
            )
        records = records.filter(status=status_value)

    attendance = [
        {
            "id": record.id,
            "student_pk": record.student_id,
            "student_name": record.student.name,
            "student_id": record.student.student_id,
            "course_id": record.course_id,
            "course_title": record.course.title,
            "course_code": record.course.course_code,
            "department": record.course.department.name,
            "date": record.date.isoformat(),
            "status": record.status,
            "teacher_id": record.marked_by_id,
            "teacher_name": record.marked_by.full_name,
            "teacher_employee_id": record.marked_by.employee_id,
        }
        for record in records.order_by(
            "-date",
            "course__course_code",
            "student__name",
            "id",
        )
    ]
    return JsonResponse({
        "success": True,
        "total_records": len(attendance),
        "attendance": attendance,
    })


def _admin_attendance_summary():
    records = Attendance.objects.all()
    counts = records.aggregate(
        total_records=Count("id"),
        present=Count("id", filter=Q(status="present")),
        absent=Count("id", filter=Q(status="absent")),
        late=Count("id", filter=Q(status="late")),
    )
    total = counts["total_records"]
    counts["attendance_percentage"] = (
        round(counts["present"] * 100.0 / total, 2) if total else 0
    )

    course_summaries = Course.objects.values(
        "id",
        "title",
        "course_code",
    ).annotate(
        total_records=Count("attendance_records"),
        present=Count(
            "attendance_records",
            filter=Q(attendance_records__status="present"),
        ),
        absent=Count(
            "attendance_records",
            filter=Q(attendance_records__status="absent"),
        ),
        late=Count(
            "attendance_records",
            filter=Q(attendance_records__status="late"),
        ),
    ).order_by("course_code")
    counts["course_wise_summary"] = [
        {
            "course_id": summary["id"],
            "course_title": summary["title"],
            "course_code": summary["course_code"],
            "total_records": summary["total_records"],
            "present": summary["present"],
            "absent": summary["absent"],
            "late": summary["late"],
            "attendance_percentage": round(
                summary["present"] * 100.0 / summary["total_records"], 2
            ) if summary["total_records"] else 0,
        }
        for summary in course_summaries
    ]

    student_summaries = Student.objects.values(
        "id",
        "name",
        "student_id",
    ).annotate(
        total_records=Count("attendance_records"),
        present=Count(
            "attendance_records",
            filter=Q(attendance_records__status="present"),
        ),
        absent=Count(
            "attendance_records",
            filter=Q(attendance_records__status="absent"),
        ),
        late=Count(
            "attendance_records",
            filter=Q(attendance_records__status="late"),
        ),
    ).order_by("name", "student_id")
    counts["student_wise_summary"] = [
        {
            "student_pk": summary["id"],
            "student_name": summary["name"],
            "student_id": summary["student_id"],
            "total_records": summary["total_records"],
            "present": summary["present"],
            "absent": summary["absent"],
            "late": summary["late"],
            "attendance_percentage": round(
                summary["present"] * 100.0 / summary["total_records"], 2
            ) if summary["total_records"] else 0,
        }
        for summary in student_summaries
    ]
    return counts


@role_required("admin")
def admin_attendance_summary(request):
    if request.method != "GET":
        return JsonResponse(
            {"success": False, "error": "Only GET method is allowed"},
            status=405,
        )
    return JsonResponse({
        "success": True,
        **_admin_attendance_summary(),
    })


@role_required("admin")
def attendance_status(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    summary = _admin_attendance_summary()
    return JsonResponse({
        "success": True,
        "attendance_status": {
            "available": True,
            "message": "Attendance summary loaded successfully.",
            "data": summary,
        }
    })
def test_attendance_status(request):
    return HttpResponse("""
        <h2>Attendance Status Test</h2>

        <button onclick="loadAttendance()">Load Data</button>

        <pre id="result"></pre>

        <script>
            async function loadAttendance() {
                const response = await fetch(
                    "/admin/reports/attendance-status/"
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def reports_overview(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    performance = _published_result_analytics()
    attendance = _admin_attendance_summary()

    return JsonResponse({
        "success": True,
        "reports": {
            "overview": {
                "total_students": Student.objects.count(),
                "active_students": Student.objects.filter(
                    status="active"
                ).count(),
                "total_teachers": UserProfile.objects.filter(
                    role="teacher",
                    status="approved"
                ).count(),
                "total_departments": Department.objects.count(),
                "total_courses": Course.objects.count(),
            },
            "performance_trend": {
                "available": True,
                "message": "Published result analytics loaded successfully.",
                "data": performance,
            },
            "attendance_status": {
                "available": True,
                "message": "Attendance summary loaded successfully.",
                "data": attendance,
            },
            "average_score": performance["average_score"],
            "pass_rate": performance["pass_rate"],
            "message": "Published result and attendance analytics loaded successfully.",
        }
    })
def test_reports_overview(request):
    return HttpResponse("""
        <h2>Reports Overview Test</h2>

        <button onclick="loadReports()">Load Reports</button>

        <pre id="result"></pre>

        <script>
            async function loadReports() {
                const response = await fetch(
                    "/admin/reports/overview/"
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
@role_required("admin")
def department_comparison(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET method is allowed"},
            status=405
        )

    departments = Department.objects.all().order_by("code")
    comparison = []
    for department in departments:
        metrics = _department_academic_metrics(department)
        comparison.append({
            "department": metrics["department"],
            "students": metrics["students"],
            "faculty": metrics["faculty"],
            "courses": metrics["courses"],
            "attendance": metrics["attendance"],
            "average_score": metrics["average_score"],
            "pass_rate": metrics["pass_rate"],
            "total_published_results": metrics["total_published_results"],
            "status": metrics["status"],
        })

    return JsonResponse({
        "success": True,
        "comparison": comparison
    })

def test_department_comparison(request):
    return HttpResponse("""
        <h2>Department Comparison Test</h2>

        <button onclick="loadComparison()">Load Comparison</button>

        <pre id="result"></pre>

        <script>
            async function loadComparison() {
                const response = await fetch(
                    "/admin/reports/department-comparison/"
                );

                const data = await response.json();

                document.getElementById("result").textContent =
                    JSON.stringify(data, null, 2);
            }
        </script>
    """)
