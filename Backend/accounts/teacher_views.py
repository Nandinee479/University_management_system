import json
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from functools import wraps

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Q
from django.http import JsonResponse
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.views.decorators.csrf import ensure_csrf_cookie

from .assignment_file_utils import assignment_file_download_response
from .models import (
    Attendance,
    Assignment,
    AssignmentSubmission,
    ClassSchedule,
    Course,
    Enrollment,
    Exam,
    Result,
    Student,
    UserProfile,
)


def approved_teacher_required(view):
    @wraps(view)
    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"error": "Please login first"}, status=401)
        if not request.user.is_active:
            return JsonResponse({"error": "Inactive user account"}, status=403)
        try:
            profile = request.user.userprofile
        except UserProfile.DoesNotExist:
            return JsonResponse({"error": "User profile not found"}, status=403)
        if profile.role != "teacher":
            return JsonResponse({"error": "Approved teacher access required"}, status=403)
        if profile.status != "approved":
            return JsonResponse({"error": "Teacher account is not approved"}, status=403)
        try:
            teacher = request.user.teacher
        except Exception:
            return JsonResponse({"error": "Teacher profile not found"}, status=403)
        if teacher.status != "active":
            return JsonResponse({"error": "Inactive teacher account"}, status=403)
        request.teacher = teacher
        return view(request, *args, **kwargs)
    return wrapper


def parse_json(request):
    try:
        data = json.loads(request.body or "{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, JsonResponse({"error": "Invalid JSON structure"}, status=400)
    if not isinstance(data, dict):
        return None, JsonResponse({"error": "JSON body must be an object"}, status=400)
    return data, None


def assigned_courses(teacher):
    return Course.objects.filter(assigned_teacher=teacher).select_related("department")


def course_or_error(teacher, course_id):
    try:
        return Course.objects.select_related("department").get(
            id=course_id, assigned_teacher=teacher
        ), None
    except (Course.DoesNotExist, ValueError, TypeError):
        return None, JsonResponse({"error": "Course not found or not assigned"}, status=403)


def _assignment_or_error(teacher, assignment_id):
    try:
        return Assignment.objects.select_related(
            "course", "created_by"
        ).get(
            id=assignment_id,
            course__assigned_teacher=teacher,
        ), None
    except (Assignment.DoesNotExist, ValueError, TypeError):
        return None, JsonResponse(
            {"error": "Assignment not found or access denied"},
            status=403,
        )


def _assignment_submission_or_error(teacher, submission_id):
    try:
        return AssignmentSubmission.objects.select_related(
            "assignment__course", "student", "graded_by"
        ).get(
            id=submission_id,
            assignment__course__assigned_teacher=teacher,
        ), None
    except (AssignmentSubmission.DoesNotExist, ValueError, TypeError):
        return None, JsonResponse(
            {"error": "Submission not found or access denied"},
            status=403,
        )


def _serialize_assignment(assignment):
    return {
        "id": assignment.id,
        "course_id": assignment.course_id,
        "course_code": assignment.course.course_code,
        "course_title": assignment.course.title,
        "title": assignment.title,
        "description": assignment.description,
        "due_date": assignment.due_date.isoformat(),
        "total_marks": str(assignment.total_marks),
        "created_by": assignment.created_by.full_name,
        "created_at": assignment.created_at.isoformat(),
        "updated_at": assignment.updated_at.isoformat(),
    }


def _serialize_assignment_submission(submission):
    data = {
        "id": submission.id,
        "assignment_id": submission.assignment_id,
        "student_id": submission.student.student_id,
        "student_name": submission.student.name,
        "submission_text": submission.submission_text,
        "submitted_at": submission.submitted_at.isoformat(),
        "marks": str(submission.marks) if submission.marks is not None else None,
        "feedback": submission.feedback,
        "graded_by": (
            submission.graded_by.full_name if submission.graded_by_id else None
        ),
        "graded_at": submission.graded_at.isoformat() if submission.graded_at else None,
        "has_file": bool(submission.file),
    }
    data["file_download_url"] = (
        f"/teacher/assignment-submissions/{submission.id}/download/"
        if submission.file else None
    )
    return data


def _parse_assignment_total_marks(value):
    try:
        marks = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None, JsonResponse(
            {"error": "A valid total_marks value is required"}, status=400
        )
    if not marks.is_finite() or marks <= 0:
        return None, JsonResponse(
            {"error": "total_marks must be a positive number"}, status=400
        )
    try:
        Assignment._meta.get_field("total_marks").clean(marks, None)
    except ValidationError as error:
        return None, JsonResponse(
            {"error": f"total_marks: {'; '.join(error.messages)}"}, status=400
        )
    return marks, None


def _parse_assignment_due_date(value):
    if not isinstance(value, str):
        return None
    due_date = parse_datetime(value)
    if due_date is None:
        return None
    if timezone.is_naive(due_date):
        due_date = timezone.make_aware(due_date, timezone.get_current_timezone())
    return due_date


@approved_teacher_required
def teacher_assignments(request):
    if request.method == "GET":
        course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
        assignments = Assignment.objects.filter(
            course_id__in=course_ids,
        ).select_related("course", "created_by").order_by("due_date", "id")
        serialized = [_serialize_assignment(item) for item in assignments]
        return JsonResponse({
            "success": True,
            "total_assignments": len(serialized),
            "assignments": serialized,
        })

    if request.method != "POST":
        return JsonResponse({"error": "Only GET and POST methods are allowed"}, status=405)

    data, error = parse_json(request)
    if error:
        return error

    course_id = data.get("course")
    if isinstance(course_id, bool) or not isinstance(course_id, (int, str)):
        return JsonResponse({"error": "A valid course is required"}, status=400)
    if isinstance(course_id, str) and not course_id.isdecimal():
        return JsonResponse({"error": "A valid course is required"}, status=400)
    course, error = course_or_error(request.teacher, course_id)
    if error:
        return error

    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        return JsonResponse({"error": "Title is required"}, status=400)
    title = title.strip()
    try:
        title = Assignment._meta.get_field("title").clean(title, None)
    except ValidationError as error:
        return JsonResponse({"error": f"title: {'; '.join(error.messages)}"}, status=400)

    description = data.get("description", "")
    if not isinstance(description, str):
        return JsonResponse({"error": "description must be a string"}, status=400)

    due_date = _parse_assignment_due_date(data.get("due_date"))
    if due_date is None:
        return JsonResponse({"error": "due_date must be a valid ISO datetime"}, status=400)

    total_marks, error = _parse_assignment_total_marks(data.get("total_marks"))
    if error:
        return error

    assignment = Assignment.objects.create(
        course=course,
        created_by=request.teacher,
        title=title,
        description=description,
        due_date=due_date,
        total_marks=total_marks,
    )
    assignment = Assignment.objects.select_related("course", "created_by").get(
        pk=assignment.pk
    )
    return JsonResponse({
        "success": True,
        "message": "Assignment created",
        "assignment": _serialize_assignment(assignment),
    }, status=201)


@approved_teacher_required
def teacher_assignment_update(request, assignment_id):
    if request.method != "PUT":
        return JsonResponse({"error": "Only PUT method is allowed"}, status=405)
    assignment, error = _assignment_or_error(request.teacher, assignment_id)
    if error:
        return error

    data, error = parse_json(request)
    if error:
        return error
    if "course" in data:
        return JsonResponse({"error": "Assignment course cannot be changed"}, status=400)

    if "title" in data:
        title = data["title"]
        if not isinstance(title, str) or not title.strip():
            return JsonResponse({"error": "Title is required"}, status=400)
        try:
            assignment.title = Assignment._meta.get_field("title").clean(
                title.strip(), None
            )
        except ValidationError as error:
            return JsonResponse({"error": f"title: {'; '.join(error.messages)}"}, status=400)

    if "description" in data:
        if not isinstance(data["description"], str):
            return JsonResponse({"error": "description must be a string"}, status=400)
        assignment.description = data["description"]

    if "due_date" in data:
        due_date = _parse_assignment_due_date(data["due_date"])
        if due_date is None:
            return JsonResponse({"error": "due_date must be a valid ISO datetime"}, status=400)
        assignment.due_date = due_date

    if "total_marks" in data:
        total_marks, error = _parse_assignment_total_marks(data["total_marks"])
        if error:
            return error
        assignment.total_marks = total_marks

    assignment.save()
    assignment = Assignment.objects.select_related("course", "created_by").get(
        pk=assignment.pk
    )
    return JsonResponse({
        "success": True,
        "message": "Assignment updated",
        "assignment": _serialize_assignment(assignment),
    })


@approved_teacher_required
def teacher_assignment_submissions(request, assignment_id):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    assignment, error = _assignment_or_error(request.teacher, assignment_id)
    if error:
        return error
    submissions = AssignmentSubmission.objects.filter(
        assignment=assignment,
    ).select_related("student", "graded_by").order_by("student__name", "id")
    serialized = [_serialize_assignment_submission(item) for item in submissions]
    return JsonResponse({
        "success": True,
        "total_submissions": len(serialized),
        "submissions": serialized,
    })


@approved_teacher_required
def teacher_assignment_submission_grade(request, submission_id):
    if request.method != "PUT":
        return JsonResponse({"error": "Only PUT method is allowed"}, status=405)
    submission, error = _assignment_submission_or_error(
        request.teacher, submission_id
    )
    if error:
        return error

    data, error = parse_json(request)
    if error:
        return error
    try:
        marks = Decimal(str(data["marks"]))
    except (KeyError, InvalidOperation, TypeError, ValueError):
        return JsonResponse({"error": "A valid marks value is required"}, status=400)
    if not marks.is_finite() or marks < 0:
        return JsonResponse({"error": "Marks must be a non-negative number"}, status=400)
    if marks > submission.assignment.total_marks:
        return JsonResponse(
            {"error": "Marks cannot exceed assignment total_marks"}, status=400
        )
    try:
        AssignmentSubmission._meta.get_field("marks").clean(marks, None)
    except ValidationError as error:
        return JsonResponse({"error": f"marks: {'; '.join(error.messages)}"}, status=400)

    feedback = data.get("feedback", "")
    if not isinstance(feedback, str):
        return JsonResponse({"error": "feedback must be a string"}, status=400)

    submission.marks = marks
    submission.feedback = feedback
    submission.graded_by = request.teacher
    submission.graded_at = timezone.now()
    submission.save(update_fields=["marks", "feedback", "graded_by", "graded_at"])
    return JsonResponse({
        "success": True,
        "message": "Submission graded",
        "submission": _serialize_assignment_submission(submission),
    })


@approved_teacher_required
def teacher_assignment_submission_download(request, submission_id):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    submission, error = _assignment_submission_or_error(
        request.teacher, submission_id
    )
    if error:
        return error
    return assignment_file_download_response(submission.file)


def parse_attendance_course_id(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value > 0 else None
    if isinstance(value, str) and value.isdecimal():
        course_id = int(value)
        return course_id if course_id > 0 else None
    return None


def parse_attendance_date(value):
    if not isinstance(value, str):
        return None
    try:
        parsed_date = datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None
    return parsed_date if parsed_date.isoformat() == value else None


def serialize_course(course):
    attendance_count = Attendance.objects.filter(course=course).count()
    present_count = Attendance.objects.filter(course=course, status="present").count()
    result_stats = Result.objects.filter(course=course).aggregate(
        average=Avg("marks_obtained"),
        total=Count("id"),
    )
    attendance_rate = (present_count * 100.0 / attendance_count) if attendance_count else None
    average_score = None
    if result_stats["total"]:
        scores = [(float(r.marks_obtained) * 100.0 / float(r.total_marks))
                  for r in Result.objects.filter(course=course)]
        average_score = round(sum(scores) / len(scores), 2)
    enrollment_count = Enrollment.objects.filter(course=course).count()
    return {
        "id": course.id,
        "course_code": course.course_code,
        "title": course.title,
        "credits": course.credits,
        "semester": course.semester,
        "department": course.department.name,
        "department_name": course.department.name,
        "department_code": course.department.code,
        "description": course.description,
        "enrolled_students": enrollment_count,
        "attendance_percentage": round(attendance_rate, 2) if attendance_rate is not None else None,
        "average_score": average_score,
        "total_result_count": result_stats["total"],
    }


@approved_teacher_required
@ensure_csrf_cookie
def teacher_dashboard(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    courses = assigned_courses(request.teacher)
    course_ids = list(courses.values_list("id", flat=True))
    student_ids = list(Enrollment.objects.filter(course_id__in=course_ids).values_list("student_id", flat=True).distinct())
    attendance = Attendance.objects.filter(course_id__in=course_ids)
    attendance_count = attendance.count()
    present_count = attendance.filter(status="present").count()
    attendance_rate = round(present_count * 100.0 / attendance_count, 2) if attendance_count else None
    results = Result.objects.filter(course_id__in=course_ids)
    percentages = [float(r.marks_obtained) * 100.0 / float(r.total_marks) for r in results if r.total_marks]
    average_score = round(sum(percentages) / len(percentages), 2) if percentages else None
    attendance_by_course = []
    for course in courses:
        records = Attendance.objects.filter(course=course)
        total = records.count()
        present = records.filter(status="present").count()
        attendance_by_course.append({
            "course_code": course.course_code,
            "title": course.title,
            "attendance_rate": round(present * 100.0 / total, 2) if total else None,
        })
    today = date.today()
    day_name = today.strftime("%A")
    today_schedule = list(ClassSchedule.objects.filter(
        course_id__in=course_ids, day__iexact=day_name
    ).select_related("course").order_by("start_time").values(
        "id", "day", "start_time", "end_time", "room",
        "course__course_code", "course__title"
    ))
    recent_marks = list(results.filter(created_by=request.teacher).select_related(
        "student", "course"
    ).order_by("-exam_date", "-updated_at")[:10].values(
        "id", "exam_type", "marks_obtained", "total_marks", "exam_date",
        "student__name", "student__student_id", "course__course_code", "course__title"
    ))
    return JsonResponse({
        "success": True,
        "teacher": {
            "name": request.teacher.full_name,
            "designation": request.teacher.designation,
            "department": request.teacher.department,
        },
        "my_courses_count": len(course_ids),
        "my_students_count": len(student_ids),
        "attendance_rate": attendance_rate,
        "average_class_score": average_score,
        "attendance_by_course": attendance_by_course,
        "today_schedule": [
            {
                "id": item["id"],
                "course_code": item["course__course_code"],
                "course_title": item["course__title"],
                "day": item["day"],
                "start_time": item["start_time"].isoformat(),
                "end_time": item["end_time"].isoformat(),
                "room": item["room"],
            } for item in today_schedule
        ],
        "courses": [serialize_course(course) for course in courses],
        "recent_marks": [
            {
                "id": item["id"],
                "student_name": item["student__name"],
                "student_id": item["student__student_id"],
                "course_code": item["course__course_code"],
                "course_title": item["course__title"],
                "exam_type": item["exam_type"],
                "marks_obtained": str(item["marks_obtained"]),
                "total_marks": str(item["total_marks"]),
                "exam_date": item["exam_date"].isoformat(),
            } for item in recent_marks
        ],
    })


@approved_teacher_required
def teacher_courses(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    courses = assigned_courses(request.teacher).order_by("course_code")
    return JsonResponse({"success": True, "total_courses": courses.count(), "courses": [serialize_course(c) for c in courses]})


@approved_teacher_required
def teacher_course_detail(request, course_id):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course, error = course_or_error(request.teacher, course_id)
    if error:
        return error
    return JsonResponse({"success": True, "course": serialize_course(course)})


@approved_teacher_required
def teacher_students(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    enrollments = Enrollment.objects.filter(course_id__in=course_ids).select_related("student", "course")
    course_filter = request.GET.get("course")
    if course_filter:
        course, error = course_or_error(request.teacher, course_filter)
        if error:
            return error
        enrollments = enrollments.filter(course=course)
    search = request.GET.get("search", "").strip()
    if search:
        enrollments = enrollments.filter(Q(student__name__icontains=search) | Q(student__student_id__icontains=search))
    students = {}
    for enrollment in enrollments:
        student = enrollment.student
        if student.student_id not in students:
            students[student.student_id] = {
                "name": student.name,
                "student_id": student.student_id,
                "email": student.email,
                "department": student.department,
                "semester": student.semester,
                "status": student.status,
                "enrolled_courses": [],
            }
        if enrollment.course.course_code not in [c["course_code"] for c in students[student.student_id]["enrolled_courses"]]:
            students[student.student_id]["enrolled_courses"].append({
                "id": enrollment.course.id,
                "course_code": enrollment.course.course_code,
                "title": enrollment.course.title,
            })
    return JsonResponse({"success": True, "total_students": len(students), "students": list(students.values())})


@approved_teacher_required
def teacher_student_detail(request, student_id):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    enrollments = Enrollment.objects.filter(course_id__in=course_ids, student__student_id=student_id).select_related("student", "course")
    if not enrollments.exists():
        return JsonResponse({"error": "Student not found among your assigned courses"}, status=403)
    student = enrollments.first().student
    return JsonResponse({
        "success": True,
        "student": {
            "name": student.name, "student_id": student.student_id, "email": student.email,
            "department": student.department, "semester": student.semester, "status": student.status,
            "phone": student.phone, "gender": student.gender,
            "enrolled_courses": [{"id": e.course.id, "course_code": e.course.course_code, "title": e.course.title} for e in enrollments],
        },
    })


@approved_teacher_required
@ensure_csrf_cookie
def teacher_attendance(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    return JsonResponse({
        "success": True,
        "courses": [{"id": c.id, "course_code": c.course_code, "title": c.title} for c in assigned_courses(request.teacher)],
    })


@approved_teacher_required
def teacher_attendance_students(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_id = parse_attendance_course_id(request.GET.get("course"))
    date_value = request.GET.get("date")
    if not course_id or not date_value:
        return JsonResponse({"error": "course and date are required"}, status=400)
    course, error = course_or_error(request.teacher, course_id)
    if error:
        return error
    attendance_date = parse_attendance_date(date_value)
    if attendance_date is None:
        return JsonResponse({"error": "Invalid date format"}, status=400)
    records = Enrollment.objects.filter(course=course).select_related("student").order_by("student__name")
    statuses = dict(Attendance.objects.filter(course=course, date=attendance_date).values_list("student_id", "status"))
    return JsonResponse({
        "success": True,
        "date": attendance_date.isoformat(),
        "course": {"id": course.id, "course_code": course.course_code, "title": course.title},
        "students": [
            {"student_id": e.student.student_id, "name": e.student.name, "status": statuses.get(e.student.id)}
            for e in records
        ],
    })


@approved_teacher_required
def teacher_attendance_mark(request):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)
    data, error = parse_json(request)
    if error:
        return error
    course_id = parse_attendance_course_id(data.get("course"))
    date_value = data.get("date")
    records = data.get("records")
    if not course_id or not date_value or not isinstance(records, list):
        return JsonResponse({"error": "course, date, and records are required"}, status=400)
    attendance_date = parse_attendance_date(date_value)
    if attendance_date is None:
        return JsonResponse({"error": "Invalid date format"}, status=400)

    allowed = {"present", "absent", "late"}
    validated_records = []
    seen = set()
    for item in records:
        if not isinstance(item, dict):
            return JsonResponse({"error": "Each attendance record must be an object"}, status=400)
        student_id = item.get("student_id")
        status_value = item.get("status")
        if (
            not isinstance(student_id, str)
            or not student_id
            or student_id != student_id.strip()
            or not isinstance(status_value, str)
        ):
            return JsonResponse({"error": "Invalid attendance record"}, status=400)
        if student_id in seen:
            return JsonResponse({"error": "Duplicate student attendance record"}, status=400)
        if status_value not in allowed:
            return JsonResponse({"error": "Invalid attendance status"}, status=400)
        seen.add(student_id)
        validated_records.append((student_id, status_value))

    with transaction.atomic():
        course = Course.objects.select_for_update().filter(
            id=course_id,
            assigned_teacher=request.teacher,
        ).first()
        if course is None:
            return JsonResponse({"error": "Course not found or not assigned"}, status=403)

        students = {
            student.student_id: student
            for student in Student.objects.select_for_update().filter(
                student_id__in=[student_id for student_id, _ in validated_records]
            )
        }
        if len(students) != len(validated_records):
            return JsonResponse({"error": "Student not found"}, status=400)

        enrolled_student_ids = set(
            Enrollment.objects.select_for_update().filter(
                course=course,
                student__student_id__in=students,
            ).values_list("student__student_id", flat=True)
        )
        if enrolled_student_ids != set(students):
            return JsonResponse(
                {"error": "One or more students are not enrolled in this course"},
                status=400,
            )

        for student_id, status_value in validated_records:
            Attendance.objects.update_or_create(
                student=students[student_id],
                course=course,
                date=attendance_date,
                defaults={"status": status_value, "marked_by": request.teacher},
            )
    return JsonResponse({
        "success": True,
        "message": "Attendance saved",
        "saved": len(validated_records),
    })


@approved_teacher_required
def teacher_attendance_history(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    records = Attendance.objects.filter(course_id__in=course_ids).select_related("student", "course")
    course_id_value = request.GET.get("course")
    date_from = request.GET.get("from")
    date_to = request.GET.get("to")
    if course_id_value:
        course_id = parse_attendance_course_id(course_id_value)
        if course_id is None:
            return JsonResponse({"error": "Invalid course ID"}, status=400)
        course, error = course_or_error(request.teacher, course_id)
        if error:
            return error
        records = records.filter(course=course)
    if date_from:
        parsed_date_from = parse_attendance_date(date_from)
        if parsed_date_from is None:
            return JsonResponse({"error": "Invalid date range"}, status=400)
        records = records.filter(date__gte=parsed_date_from)
    if date_to:
        parsed_date_to = parse_attendance_date(date_to)
        if parsed_date_to is None:
            return JsonResponse({"error": "Invalid date range"}, status=400)
        records = records.filter(date__lte=parsed_date_to)
    single_date = request.GET.get("date")
    if single_date:
        parsed_single_date = parse_attendance_date(single_date)
        if parsed_single_date is None:
            return JsonResponse({"error": "Invalid date format"}, status=400)
        records = records.filter(date=parsed_single_date)
    records = records.order_by("-date", "course__course_code", "student__name")
    summary = {
        "present": records.filter(status="present").count(),
        "absent": records.filter(status="absent").count(),
        "late": records.filter(status="late").count(),
    }
    return JsonResponse({
        "success": True,
        "summary": summary,
        "attendance": [
            {
                "id": r.id, "student_name": r.student.name, "student_id": r.student.student_id,
                "course_code": r.course.course_code, "course_title": r.course.title,
                "date": r.date.isoformat(), "status": r.status,
            } for r in records
        ],
    })


def grade_for_percentage(percentage):
    if percentage >= 80:
        return "A"
    if percentage >= 70:
        return "B"
    if percentage >= 60:
        return "C"
    if percentage >= 50:
        return "D"
    return "F"


@approved_teacher_required
def teacher_results(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    results = Result.objects.filter(course_id__in=course_ids).select_related("student", "course", "created_by")
    course_id = request.GET.get("course")
    exam_type = request.GET.get("exam_type")
    search = request.GET.get("search", "").strip()
    if course_id:
        course, error = course_or_error(request.teacher, course_id)
        if error:
            return error
        results = results.filter(course=course)
    if exam_type:
        results = results.filter(exam_type__iexact=exam_type)
    if search:
        results = results.filter(Q(student__name__icontains=search) | Q(student__student_id__icontains=search))
    results = results.order_by("-exam_date", "-updated_at")
    return JsonResponse({
        "success": True,
        "results": [serialize_result(result, request.teacher) for result in results],
    })


def serialize_result(result, teacher=None):
    percentage = round(float(result.marks_obtained) * 100.0 / float(result.total_marks), 2)
    return {
        "id": result.id,
        "student_name": result.student.name,
        "student_id": result.student.student_id,
        "course_id": result.course.id,
        "course_code": result.course.course_code,
        "course_title": result.course.title,
        "exam_type": result.exam_type,
        "marks_obtained": str(result.marks_obtained),
        "total_marks": str(result.total_marks),
        "percentage": percentage,
        "grade": grade_for_percentage(percentage),
        "exam_date": result.exam_date.isoformat(),
        "status": result.status,
        "editable": (
            result.status == "draft"
            and (teacher is None or result.created_by_id == teacher.id)
        ),
    }


def parse_result_marks(data):
    try:
        marks = Decimal(str(data["marks_obtained"]))
    except (KeyError, InvalidOperation, TypeError, ValueError):
        return None, None, JsonResponse(
            {"error": "A valid marks_obtained value is required"},
            status=400,
        )

    try:
        total = Decimal(str(data["total_marks"]))
    except (KeyError, InvalidOperation, TypeError, ValueError):
        return None, None, JsonResponse(
            {"error": "A valid total_marks value is required"},
            status=400,
        )

    if not marks.is_finite():
        return None, None, JsonResponse(
            {"error": "Marks obtained must be a finite number"},
            status=400,
        )
    if not total.is_finite():
        return None, None, JsonResponse(
            {"error": "Total marks must be a finite number"},
            status=400,
        )
    if marks < 0:
        return None, None, JsonResponse(
            {"error": "Marks cannot be negative"},
            status=400,
        )
    if total <= 0:
        return None, None, JsonResponse(
            {"error": "Total marks must be positive"},
            status=400,
        )
    if marks > total:
        return None, None, JsonResponse(
            {"error": "Marks obtained cannot exceed total marks"},
            status=400,
        )
    for field_name, value in (
        ("marks_obtained", marks),
        ("total_marks", total),
    ):
        try:
            Result._meta.get_field(field_name).clean(value, None)
        except ValidationError as error:
            return None, None, JsonResponse(
                {"error": f"{field_name}: {'; '.join(error.messages)}"},
                status=400,
            )
    return marks, total, None


@approved_teacher_required
def teacher_result_create(request):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)
    data, error = parse_json(request)
    if error:
        return error
    try:
        course_id = data["course"]
        student_id = data["student_id"]
        exam_type = data["exam_type"].strip()
        exam_date = datetime.strptime(data["exam_date"], "%Y-%m-%d").date()
    except (KeyError, AttributeError, TypeError, ValueError):
        return JsonResponse({"error": "Invalid result fields"}, status=400)
    if not exam_type:
        return JsonResponse({"error": "Exam type is required"}, status=400)
    if not isinstance(student_id, str) or not student_id.strip():
        return JsonResponse({"error": "A valid student_id is required"}, status=400)
    marks, total, error = parse_result_marks(data)
    if error:
        return error
    course, error = course_or_error(request.teacher, course_id)
    if error:
        return error
    try:
        student = Student.objects.get(student_id=student_id.strip())
    except Student.DoesNotExist:
        return JsonResponse({"error": "Student not found"}, status=400)
    except (TypeError, ValueError):
        return JsonResponse({"error": "A valid student_id is required"}, status=400)
    if not Enrollment.objects.filter(student=student, course=course).exists():
        return JsonResponse({"error": "Student is not enrolled in this course"}, status=400)
    try:
        with transaction.atomic():
            result = Result.objects.create(
                student=student, course=course, exam_type=exam_type,
                marks_obtained=marks, total_marks=total, exam_date=exam_date,
                created_by=request.teacher,
            )
    except IntegrityError:
        return JsonResponse({"error": "Duplicate result entry for this student, course, exam type, and date"}, status=409)
    return JsonResponse({
        "success": True,
        "message": "Marks saved",
        "result": serialize_result(result, request.teacher),
    }, status=201)


def owned_result(request, result_id):
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    try:
        return Result.objects.select_related("student", "course").get(
            id=result_id, course_id__in=course_ids, created_by=request.teacher
        ), None
    except Result.DoesNotExist:
        return None, JsonResponse({"error": "Result not found or access denied"}, status=403)


@approved_teacher_required
def teacher_result_update(request, result_id):
    if request.method != "PUT":
        return JsonResponse({"error": "Only PUT method is allowed"}, status=405)
    result, error = owned_result(request, result_id)
    if error:
        return error
    if result.status != "draft":
        return JsonResponse(
            {"error": "Only draft results can be updated"},
            status=409,
        )
    data, error = parse_json(request)
    if error:
        return error
    try:
        exam_type = data.get("exam_type", result.exam_type).strip()
        exam_date = datetime.strptime(data.get("exam_date", result.exam_date.isoformat()), "%Y-%m-%d").date()
    except (AttributeError, TypeError, ValueError):
        return JsonResponse({"error": "Invalid result fields"}, status=400)
    if not exam_type:
        return JsonResponse({"error": "Exam type is required"}, status=400)
    marks, total, error = parse_result_marks(data)
    if error:
        return error
    result.exam_type = exam_type
    result.marks_obtained = marks
    result.total_marks = total
    result.exam_date = exam_date
    updated_at = timezone.now()
    try:
        with transaction.atomic():
            updated_count = Result.objects.filter(
                pk=result.pk,
                status="draft",
                created_by=request.teacher,
                course_id__in=assigned_courses(request.teacher).values_list(
                    "id",
                    flat=True,
                ),
            ).update(
                exam_type=exam_type,
                marks_obtained=marks,
                total_marks=total,
                exam_date=exam_date,
                updated_at=updated_at,
            )
    except IntegrityError:
        return JsonResponse({"error": "Duplicate result entry"}, status=409)
    if not updated_count:
        return JsonResponse(
            {"error": "Only your draft results can be updated"},
            status=409,
        )
    result.updated_at = updated_at
    return JsonResponse({
        "success": True,
        "message": "Marks updated",
        "result": serialize_result(result, request.teacher),
    })


@approved_teacher_required
def teacher_result_delete(request, result_id):
    if request.method != "DELETE":
        return JsonResponse({"error": "Only DELETE method is allowed"}, status=405)
    result, error = owned_result(request, result_id)
    if error:
        return error
    if result.status != "draft":
        return JsonResponse(
            {"error": "Only draft results can be deleted"},
            status=409,
        )
    deleted_count, _ = Result.objects.filter(
        pk=result.pk,
        status="draft",
        created_by=request.teacher,
        course_id__in=assigned_courses(request.teacher).values_list(
            "id",
            flat=True,
        ),
    ).delete()
    if not deleted_count:
        return JsonResponse(
            {"error": "Only your draft results can be deleted"},
            status=409,
        )
    return JsonResponse({"success": True, "message": "Marks deleted"})


@approved_teacher_required
def teacher_result_submit(request, result_id):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST method is allowed"}, status=405)
    result, error = owned_result(request, result_id)
    if error:
        return error
    if result.status != "draft":
        return JsonResponse(
            {"error": "Only draft results can be submitted"},
            status=409,
        )
    updated_at = timezone.now()
    updated_count = Result.objects.filter(
        pk=result.pk,
        status="draft",
        created_by=request.teacher,
        course_id__in=assigned_courses(request.teacher).values_list(
            "id",
            flat=True,
        ),
    ).update(status="submitted", updated_at=updated_at)
    if not updated_count:
        return JsonResponse(
            {"error": "Only your draft results can be submitted"},
            status=409,
        )
    result.status = "submitted"
    result.updated_at = updated_at
    return JsonResponse({
        "success": True,
        "message": "Result submitted for review",
        "result": serialize_result(result, request.teacher),
    })


@approved_teacher_required
def teacher_result_summary(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    results = Result.objects.filter(course_id__in=course_ids)
    percentages = [float(r.marks_obtained) * 100.0 / float(r.total_marks) for r in results if r.total_marks]
    return JsonResponse({
        "success": True,
        "average_score": round(sum(percentages) / len(percentages), 2) if percentages else None,
        "top_score": round(max(percentages), 2) if percentages else None,
        "pass_rate": round(sum(p >= 50 for p in percentages) * 100.0 / len(percentages), 2) if percentages else None,
        "total_result_entries": results.count(),
    })


@approved_teacher_required
def teacher_schedule(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    schedules = ClassSchedule.objects.filter(course_id__in=course_ids).select_related("course").order_by("day", "start_time")
    day_order = {"Monday": 1, "Tuesday": 2, "Wednesday": 3, "Thursday": 4, "Friday": 5, "Saturday": 6, "Sunday": 7}
    schedules = sorted(schedules, key=lambda s: (day_order.get(s.day.title(), 8), s.start_time))
    data = [
        {
            "id": s.id, "day": s.day, "start_time": s.start_time.isoformat(),
            "end_time": s.end_time.isoformat(), "room": s.room,
            "course_code": s.course.course_code, "course_title": s.course.title,
        } for s in schedules
    ]
    return JsonResponse({"success": True, "schedule": data})


@approved_teacher_required
def teacher_schedule_today(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    course_ids = assigned_courses(request.teacher).values_list("id", flat=True)
    today = date.today().strftime("%A")
    schedules = ClassSchedule.objects.filter(course_id__in=course_ids, day__iexact=today).select_related("course").order_by("start_time")
    data = [
        {
            "id": s.id, "day": s.day, "start_time": s.start_time.isoformat(),
            "end_time": s.end_time.isoformat(), "room": s.room,
            "course_code": s.course.course_code, "course_title": s.course.title,
        } for s in schedules
    ]
    return JsonResponse({"success": True, "date": date.today().isoformat(), "schedule": data})


@approved_teacher_required
def teacher_exams(request):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET method is allowed"}, status=405)
    exams = Exam.objects.filter(
        course__assigned_teacher=request.teacher,
    ).select_related("course").order_by("exam_date", "start_time", "id")
    data = [
        {
            "id": exam.id,
            "course_id": exam.course_id,
            "course_code": exam.course.course_code,
            "course_name": exam.course.title,
            "title": exam.title,
            "exam_date": exam.exam_date.isoformat(),
            "start_time": exam.start_time.strftime("%H:%M"),
            "end_time": exam.end_time.strftime("%H:%M"),
            "room": exam.room,
            "status": exam.status,
        }
        for exam in exams
    ]
    return JsonResponse({"success": True, "total_exams": len(data), "exams": data})


