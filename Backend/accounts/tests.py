import json
import tempfile
from datetime import date, time, timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from .models import (
    Attendance,
    Assignment,
    AssignmentSubmission,
    ClassSchedule,
    Course,
    Department,
    Enrollment,
    Exam,
    Notice,
    Result,
    Student,
    Teacher,
    UserProfile,
)


class StudentApiTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="admin", password="test-password")
        UserProfile.objects.create(user=self.user, role="admin")
        self.client.login(username="admin", password="test-password")

    def test_student_detail_requires_authentication(self):
        student = Student.objects.create(
            name="Nadia",
            student_id="S-103",
            department="CSE",
            semester=3,
        )
        self.client.logout()

        response = self.client.get(f"/student/{student.student_id}/")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), {"error": "Please login first"})

    def test_student_detail_returns_details_when_authenticated(self):
        student = Student.objects.create(
            name="Nadia",
            student_id="S-104",
            department="CSE",
            semester=3,
            email="nadia@example.com",
            phone="555-0123",
            gender="female",
        )

        response = self.client.get(f"/student/{student.student_id}/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "name": "Nadia",
                "student_id": student.student_id,
                "department": "CSE",
                "semester": 3,
                "status": "active",
                "email": "nadia@example.com",
                "phone": "555-0123",
                "gender": "female",
            },
        )

    def test_student_optional_fields_default_to_blank(self):
        student = Student.objects.create(
            name="Nadia",
            student_id="S-105",
            department="CSE",
        )

        self.assertEqual(student.email, "")
        self.assertEqual(student.phone, "")
        self.assertEqual(student.gender, "")

    def test_create_and_filter_student(self):
        response = self.client.post(
            "/student/create/",
            data=json.dumps({
                "name": "Nadia",
                "student_id": "S-100",
                "department": "CSE",
                "semester": 3,
                "status": "active",
                "email": "nadia@example.com",
                "phone": "555-0123",
                "gender": "female",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)

        student = Student.objects.get(student_id="S-100")
        department = Department.objects.create(name="Computer Science", code="CSE")
        course = Course.objects.create(
            course_code="CSE100",
            title="Algorithms",
            credits=3,
            semester=3,
            department=department,
            instructor_name="Course Teacher",
        )
        Enrollment.objects.create(student=student, course=course)

        response = self.client.get("/student/", {"search": "S-100"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["student_id"], "S-100")
        self.assertEqual(response.json()[0]["email"], "nadia@example.com")
        self.assertEqual(response.json()[0]["phone"], "555-0123")
        self.assertEqual(response.json()[0]["gender"], "female")
        self.assertEqual(response.json()[0]["courses"], ["Algorithms"])

    def test_create_student_allows_omitted_optional_fields(self):
        response = self.client.post(
            "/student/create/",
            data=json.dumps({
                "name": "Nadia",
                "student_id": "S-111",
                "department": "CSE",
                "semester": 3,
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        student = Student.objects.get(student_id="S-111")
        self.assertEqual(student.email, "")
        self.assertEqual(student.phone, "")
        self.assertEqual(student.gender, "")

    def test_create_student_rejects_invalid_email(self):
        response = self.client.post(
            "/student/create/",
            data=json.dumps({
                "name": "Nadia",
                "student_id": "S-106",
                "department": "CSE",
                "semester": 3,
                "email": "not-an-email",
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": "Invalid email address"})

    def test_create_student_rejects_invalid_gender(self):
        response = self.client.post(
            "/student/create/",
            data=json.dumps({
                "name": "Nadia",
                "student_id": "S-107",
                "department": "CSE",
                "semester": 3,
                "gender": "unknown",
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": "Invalid gender"})

    def test_create_rejects_invalid_semester(self):
        response = self.client.post(
            "/student/create/",
            data=json.dumps({
                "name": "Nadia",
                "student_id": "S-101",
                "department": "CSE",
                "semester": 0,
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_update_and_delete_student(self):
        student = Student.objects.create(
            name="Old Name",
            student_id="S-102",
            department="CSE",
            semester=1,
        )

        response = self.client.put(
            f"/student/{student.student_id}/update/",
            data=json.dumps({
                "name": "New Name",
                "department": "EEE",
                "semester": 2,
                "status": "inactive",
                "email": "new@example.com",
                "phone": "555-0456",
                "gender": "other",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)

        student.refresh_from_db()
        self.assertEqual(student.name, "New Name")
        self.assertEqual(student.semester, 2)
        self.assertEqual(student.status, "inactive")
        self.assertEqual(student.email, "new@example.com")
        self.assertEqual(student.phone, "555-0456")
        self.assertEqual(student.gender, "other")

        response = self.client.delete(f"/student/{student.student_id}/delete/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Student.objects.filter(student_id="S-102").exists())

    def test_update_preserves_omitted_optional_fields(self):
        student = Student.objects.create(
            name="Nadia",
            student_id="S-108",
            department="CSE",
            email="nadia@example.com",
            phone="555-0123",
            gender="female",
        )

        response = self.client.put(
            f"/student/{student.student_id}/update/",
            data=json.dumps({"name": "Updated Nadia"}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        student.refresh_from_db()
        self.assertEqual(student.email, "nadia@example.com")
        self.assertEqual(student.phone, "555-0123")
        self.assertEqual(student.gender, "female")

    def test_update_can_clear_optional_fields(self):
        student = Student.objects.create(
            name="Nadia",
            student_id="S-109",
            department="CSE",
            email="nadia@example.com",
            phone="555-0123",
            gender="female",
        )

        response = self.client.put(
            f"/student/{student.student_id}/update/",
            data=json.dumps({"email": "", "phone": "", "gender": ""}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        student.refresh_from_db()
        self.assertEqual(student.email, "")
        self.assertEqual(student.phone, "")
        self.assertEqual(student.gender, "")

    def test_update_rejects_invalid_email_and_gender(self):
        student = Student.objects.create(
            name="Nadia",
            student_id="S-110",
            department="CSE",
        )

        for field, value, error in (
            ("email", "not-an-email", "Invalid email address"),
            ("gender", "unknown", "Invalid gender"),
        ):
            with self.subTest(field=field):
                response = self.client.put(
                    f"/student/{student.student_id}/update/",
                    data=json.dumps({field: value}),
                    content_type="application/json",
                )

                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": error})


class RegistrationApiTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(
            name="Computer Science",
            code="CSE",
        )

    def student_payload(self, **overrides):
        payload = {
            "username": "student@example.com",
            "email": "student@example.com",
            "password": "Y7!mQ3vP9xK2",
            "confirm_password": "Y7!mQ3vP9xK2",
            "role": "student",
            "full_name": "Registered Student",
            "phone": "555-0101",
            "date_of_birth": "2003-05-14",
            "gender": "female",
            "student_id": "S-200",
            "department": "CSE",
            "semester": 3,
            "academic_year": "2025-2026",
        }
        payload.update(overrides)
        return payload

    def teacher_payload(self, **overrides):
        payload = {
            "username": "faculty@example.com",
            "email": "faculty@example.com",
            "password": "N4@fT8qL2xP7",
            "confirm_password": "N4@fT8qL2xP7",
            "role": "teacher",
            "full_name": "Registered Faculty",
            "phone": "555-0202",
            "date_of_birth": "1985-07-12",
            "gender": "other",
            "employee_id": "T-100",
            "department": "Computer Science",
            "designation": "Lecturer",
            "qualification": "MSc Computer Science",
            "experience": 7,
            "join_date": "2020-08-01",
        }
        payload.update(overrides)
        return payload

    def post_registration(self, payload, *, csrf=False, origin=None):
        client = self.client
        if csrf:
            client = Client(enforce_csrf_checks=True)
            client.get("/login/")  # prime CSRF cookie (ensure_csrf_cookie)
            token = client.cookies["csrftoken"].value
            extra = {"HTTP_X_CSRFTOKEN": token}
            if origin:
                extra["HTTP_ORIGIN"] = origin
            return client.post(
                "/register/",
                data=json.dumps(payload),
                content_type="application/json",
                **extra,
            )
        return client.post(
            "/register/",
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_register_student_by_student_id(self):
        student = Student.objects.create(
            name="Roster Student",
            student_id="S-200",
            department="CSE",
        )
        response = self.post_registration(self.student_payload())

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])
        self.assertTrue(User.objects.get(username="student@example.com").check_password(
            "Y7!mQ3vP9xK2"
        ))
        profile = UserProfile.objects.get(user__username="student@example.com")
        self.assertEqual(profile.role, "student")
        self.assertEqual(profile.status, "pending")
        self.assertEqual(profile.student_id, student.id)
        student.refresh_from_db()
        self.assertEqual(student.name, "Registered Student")
        self.assertEqual(student.email, "student@example.com")
        self.assertEqual(student.phone, "555-0101")
        self.assertEqual(student.date_of_birth, date(2003, 5, 14))
        self.assertEqual(student.gender, "female")
        self.assertEqual(student.department, "CSE")
        self.assertEqual(student.semester, 3)
        self.assertEqual(student.academic_year, "2025-2026")
        self.assertNotIn("password", response.json())


    def test_register_rejects_missing_csrf_and_accepts_valid_token(self):
        Student.objects.create(name="Roster Student", student_id="S-200", department="CSE")
        payload = self.student_payload()
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.get("/login/")
        missing = csrf_client.post(
            "/register/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(missing.status_code, 403)
        bad = csrf_client.post(
            "/register/",
            data=json.dumps(payload),
            content_type="application/json",
            HTTP_X_CSRFTOKEN="bad-token",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(bad.status_code, 403)

        Student.objects.create(name="Roster Student 2", student_id="S-201", department="CSE")
        ok = self.post_registration(
            self.student_payload(username="freshstudent2", email="freshstudent2@example.com", student_id="S-201"),
            csrf=True,
            origin="http://localhost:5173",
        )
        self.assertEqual(ok.status_code, 200)
        data = ok.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["role"], "student")
        self.assertEqual(
            UserProfile.objects.get(user__username="freshstudent2").status,
            "pending",
        )
    def test_register_teacher_creates_teacher_profile(self):
        response = self.post_registration(self.teacher_payload())

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])
        teacher = Teacher.objects.get(user__username="faculty@example.com")
        profile = UserProfile.objects.get(user=teacher.user)
        self.assertEqual(profile.role, "teacher")
        self.assertEqual(profile.status, "pending")
        self.assertEqual(teacher.full_name, "Registered Faculty")
        self.assertEqual(teacher.email, "faculty@example.com")
        self.assertEqual(teacher.phone, "555-0202")
        self.assertEqual(teacher.date_of_birth, date(1985, 7, 12))
        self.assertEqual(teacher.gender, "other")
        self.assertEqual(teacher.employee_id, "T-100")
        self.assertEqual(teacher.department, "CSE")
        self.assertEqual(teacher.designation, "Lecturer")
        self.assertEqual(teacher.qualification, "MSc Computer Science")
        self.assertEqual(teacher.experience, 7)
        self.assertEqual(teacher.join_date, date(2020, 8, 1))
        self.assertTrue(teacher.user.check_password("N4@fT8qL2xP7"))

    def test_registration_rejects_missing_required_fields(self):
        response = self.post_registration({})

        self.assertEqual(response.status_code, 400)
        self.assertFalse(response.json()["success"])
        self.assertIn("error", response.json())
        self.assertEqual(User.objects.count(), 0)

    def test_registration_rejects_password_mismatch(self):
        Student.objects.create(name="Roster", student_id="S-200", department="CSE")

        response = self.post_registration(
            self.student_payload(confirm_password="different-password")
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Passwords do not match", response.json()["error"])
        self.assertFalse(User.objects.filter(username="student@example.com").exists())

    def test_registration_rejects_duplicate_username(self):
        Student.objects.create(name="Roster", student_id="S-200", department="CSE")
        User.objects.create_user(username="student@example.com", password="SafePass!2045")

        response = self.post_registration(self.student_payload())

        self.assertEqual(response.status_code, 400)
        self.assertIn("Username already exists", response.json()["error"])

    def test_registration_rejects_duplicate_email(self):
        Student.objects.create(name="Roster", student_id="S-200", department="CSE")
        User.objects.create_user(
            username="existing-user",
            email="student@example.com",
            password="SafePass!2045",
        )

        response = self.post_registration(
            self.student_payload(username="new-student-user")
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Email address is already in use", response.json()["error"])

    def test_registration_rejects_already_linked_student_id(self):
        Student.objects.create(name="Roster", student_id="S-200", department="CSE")
        self.assertEqual(
            self.post_registration(self.student_payload()).status_code,
            200,
        )

        response = self.post_registration(
            self.student_payload(
                username="another-student@example.com",
                email="another-student@example.com",
            )
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("already linked", response.json()["error"])
        self.assertEqual(Student.objects.filter(student_id="S-200").count(), 1)
        self.assertFalse(
            User.objects.filter(username="another-student@example.com").exists()
        )

    def test_registration_rejects_duplicate_employee_id_atomically(self):
        existing_user = User.objects.create_user(
            username="existing-faculty",
            email="existing-faculty@example.com",
            password="SafePass!2045",
        )
        Teacher.objects.create(
            user=existing_user,
            full_name="Existing Faculty",
            email="existing-faculty@example.com",
            phone="555-1111",
            gender="other",
            employee_id="T-100",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
        )

        response = self.post_registration(self.teacher_payload())

        self.assertEqual(response.status_code, 400)
        self.assertIn("employee ID already exists", response.json()["error"])
        self.assertFalse(User.objects.filter(username="faculty@example.com").exists())

    def test_registration_rejects_invalid_semester_and_department(self):
        Student.objects.create(name="Roster", student_id="S-200", department="CSE")

        invalid_semester = self.post_registration(
            self.student_payload(semester=0)
        )
        invalid_department = self.post_registration(
            self.student_payload(
                username="other-student@example.com",
                email="other-student@example.com",
                department="Unknown",
            )
        )

        self.assertEqual(invalid_semester.status_code, 400)
        self.assertIn("semester", invalid_semester.json()["error"])
        self.assertEqual(invalid_department.status_code, 400)
        self.assertIn("department", invalid_department.json()["error"].lower())

    def test_student_cannot_login_until_admin_approves_registration(self):
        Student.objects.create(name="Roster", student_id="S-200", department="CSE")
        self.assertEqual(
            self.post_registration(self.student_payload()).status_code,
            200,
        )
        login_payload = {
            "username": "student@example.com",
            "password": "Y7!mQ3vP9xK2",
        }

        pending_login = self.client.post(
            "/login/",
            data=json.dumps(login_payload),
            content_type="application/json",
        )
        self.assertEqual(pending_login.status_code, 403)

        admin = User.objects.create_user(username="registration-admin", password="SafePass!2045")
        UserProfile.objects.create(user=admin, role="admin", status="approved")
        admin_client = Client()
        admin_client.force_login(admin)
        approval = admin_client.post(
            "/admin/approve-student/student@example.com/"
        )
        self.assertEqual(approval.status_code, 200)

        approved_login = self.client.post(
            "/login/",
            data=json.dumps(login_payload),
            content_type="application/json",
        )
        self.assertEqual(approved_login.status_code, 200)
        self.assertEqual(approved_login.json()["role"], "student")

    def test_teacher_cannot_login_until_admin_approves_registration(self):
        self.assertEqual(
            self.post_registration(self.teacher_payload()).status_code,
            200,
        )
        login_payload = {
            "username": "faculty@example.com",
            "password": "N4@fT8qL2xP7",
        }
        pending_login = self.client.post(
            "/login/",
            data=json.dumps(login_payload),
            content_type="application/json",
        )
        self.assertEqual(pending_login.status_code, 403)

        admin = User.objects.create_user(username="teacher-registration-admin", password="SafePass!2045")
        UserProfile.objects.create(user=admin, role="admin", status="approved")
        admin_client = Client()
        admin_client.force_login(admin)
        approval = admin_client.post(
            "/admin/approve-teacher/faculty@example.com/"
        )
        self.assertEqual(approval.status_code, 200)

        approved_login = self.client.post(
            "/login/",
            data=json.dumps(login_payload),
            content_type="application/json",
        )
        self.assertEqual(approved_login.status_code, 200)
        self.assertEqual(approved_login.json()["role"], "teacher")

    def test_admin_can_list_approve_and_reject_pending_teachers(self):
        first_registration = self.post_registration(self.teacher_payload())
        second_registration = self.post_registration(
            self.teacher_payload(
                username="faculty-two@example.com",
                email="faculty-two@example.com",
                full_name="Second Registered Faculty",
                employee_id="T-101",
            )
        )
        self.assertEqual(first_registration.status_code, 200)
        self.assertEqual(second_registration.status_code, 200)

        approved_user = User.objects.get(username="faculty@example.com")
        rejected_user = User.objects.get(username="faculty-two@example.com")
        approved_profile = UserProfile.objects.get(user=approved_user)
        rejected_profile = UserProfile.objects.get(user=rejected_user)
        self.assertEqual(approved_profile.status, "pending")
        self.assertEqual(rejected_profile.status, "pending")

        admin = User.objects.create_user(
            username="teacher-approval-admin",
            password="SafePass!2045",
        )
        UserProfile.objects.create(
            user=admin,
            role="admin",
            status="approved",
        )
        admin_client = Client()
        admin_client.force_login(admin)

        response = admin_client.get("/admin/pending-teachers/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_pending"], 2)
        self.assertEqual(response.json()["total_approved"], 0)
        self.assertEqual(response.json()["total_rejected"], 0)
        self.assertEqual(response.json()["total_requests"], 2)
        teachers = {
            teacher["username"]: teacher
            for teacher in response.json()["teachers"]
        }
        teacher_data = teachers[approved_user.username]
        self.assertEqual(teacher_data["full_name"], "Registered Faculty")
        self.assertEqual(teacher_data["email"], "faculty@example.com")
        self.assertEqual(teacher_data["phone"], "555-0202")
        self.assertEqual(teacher_data["employee_id"], "T-100")
        self.assertEqual(teacher_data["department"], "CSE")
        self.assertEqual(teacher_data["designation"], "Lecturer")
        self.assertEqual(teacher_data["qualification"], "MSc Computer Science")
        self.assertEqual(teacher_data["experience"], 7)
        self.assertEqual(teacher_data["join_date"], "2020-08-01")
        self.assertEqual(teacher_data["status"], "pending")

        response = admin_client.post(
            f"/admin/approve-teacher/{approved_user.username}/"
        )
        self.assertEqual(response.status_code, 200)
        approved_profile.refresh_from_db()
        self.assertEqual(approved_profile.status, "approved")

        response = admin_client.post(
            f"/admin/reject-teacher/{rejected_user.username}/"
        )
        self.assertEqual(response.status_code, 200)
        rejected_profile.refresh_from_db()
        self.assertEqual(rejected_profile.status, "rejected")

        response = admin_client.get("/admin/pending-teachers/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "total_pending": 0,
            "total_approved": 1,
            "total_rejected": 1,
            "total_requests": 2,
            "teachers": [],
        })

    def test_teacher_approval_endpoints_reject_non_admin_users(self):
        registration = self.post_registration(self.teacher_payload())
        self.assertEqual(registration.status_code, 200)
        teacher_user = User.objects.get(username="faculty@example.com")
        teacher_client = Client()
        teacher_client.force_login(teacher_user)

        self.assertEqual(
            teacher_client.get("/admin/pending-teachers/").status_code,
            403,
        )
        self.assertEqual(
            teacher_client.post(
                "/admin/approve-teacher/faculty@example.com/"
            ).status_code,
            403,
        )
        self.assertEqual(
            teacher_client.post(
                "/admin/reject-teacher/faculty@example.com/"
            ).status_code,
            403,
        )


class StudentPanelApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="student-panel-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.admin,
            role="admin",
            status="approved",
        )

        self.student = Student.objects.create(
            name="Alex Student",
            student_id="SP-100",
            department="CSE",
            email="alex@example.com",
            semester=3,
        )
        self.student_user = User.objects.create_user(
            username="alex-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.student_user,
            role="student",
            status="approved",
            student=self.student,
        )

        self.other_student = Student.objects.create(
            name="Sam Student",
            student_id="SP-200",
            department="EEE",
            email="sam@example.com",
            semester=2,
        )
        self.other_student_user = User.objects.create_user(
            username="sam-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.other_student_user,
            role="student",
            status="approved",
            student=self.other_student,
        )

        self.department = Department.objects.create(name="Computer Science", code="CSE")
        self.teacher_user = User.objects.create_user(
            username="student-panel-teacher",
            password="test-password",
        )
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Panel Teacher",
            email="teacher@example.com",
            phone="555-0100",
            gender="other",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
        )
        self.course = Course.objects.create(
            course_code="CSE301",
            title="Data Structures",
            credits=3,
            semester=3,
            department=self.department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
        )
        Enrollment.objects.create(student=self.student, course=self.course)
        Enrollment.objects.create(student=self.other_student, course=self.course)
        ClassSchedule.objects.create(
            course=self.course,
            day="Monday",
            start_time=time(10, 0),
            end_time=time(11, 0),
            room="A-101",
        )
        Attendance.objects.create(
            student=self.student,
            course=self.course,
            date=date(2026, 12, 1),
            status="present",
            marked_by=self.teacher,
        )
        Attendance.objects.create(
            student=self.other_student,
            course=self.course,
            date=date(2026, 12, 1),
            status="absent",
            marked_by=self.teacher,
        )
        Result.objects.create(
            student=self.student,
            course=self.course,
            exam_type="Midterm",
            marks_obtained="18.00",
            total_marks="20.00",
            exam_date=date(2026, 11, 20),
            created_by=self.teacher,
            status="published",
        )
        Result.objects.create(
            student=self.other_student,
            course=self.course,
            exam_type="Midterm",
            marks_obtained="5.00",
            total_marks="20.00",
            exam_date=date(2026, 11, 20),
            created_by=self.teacher,
            status="published",
        )
        self.notice = Notice.objects.create(
            title="Exam schedule",
            message="Exams begin next week.",
            created_by=self.admin,
        )
        self.client.force_login(self.student_user)

    def _create_student_profile(self, username, student_id, status):
        student = Student.objects.create(
            name=username,
            student_id=student_id,
            department="CSE",
        )
        user = User.objects.create_user(username=username, password="test-password")
        profile = UserProfile.objects.create(
            user=user,
            role="student",
            status=status,
            student=student,
        )
        return user, profile

    def test_student_panel_endpoints_require_authentication(self):
        self.client.logout()
        paths = [
            "/student/me/",
            "/student/dashboard/",
            "/student/attendance/",
            "/student/results/",
            "/student/notices/",
            f"/student/{self.student.student_id}/courses/",
            "/admin/pending-students/",
        ]

        for path in paths:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"error": "Please login first"})

        for path in (
            "/admin/approve-student/unknown/",
            "/admin/reject-student/unknown/",
        ):
            with self.subTest(path=path):
                response = self.client.post(path)
                self.assertEqual(response.status_code, 401)

    def test_student_panel_endpoints_require_approved_linked_student(self):
        paths = [
            "/student/me/",
            "/student/dashboard/",
            "/student/attendance/",
            "/student/results/",
            "/student/notices/",
            f"/student/{self.student.student_id}/courses/",
        ]

        for status in ("pending", "rejected"):
            user, _ = self._create_student_profile(
                f"{status}-student",
                f"SP-{status.upper()}",
                status,
            )
            client = Client()
            client.force_login(user)

            for path in paths:
                with self.subTest(status=status, path=path):
                    response = client.get(path)
                    self.assertEqual(response.status_code, 403)
                    self.assertEqual(
                        response.json(),
                        {"error": "Student account is not approved"},
                    )

    def test_student_panel_returns_only_own_data_and_enrolled_schedules(self):
        profile_response = self.client.get("/student/me/")
        self.assertEqual(profile_response.status_code, 200)
        self.assertEqual(profile_response.json(), {
            "success": True,
            "student": {
                "name": "Alex Student",
                "student_id": "SP-100",
                "department": "CSE",
                "semester": 3,
                "status": "active",
                "email": "alex@example.com",
                "phone": "",
                "gender": "",
            },
        })

        dashboard_response = self.client.get("/student/dashboard/")
        self.assertEqual(dashboard_response.status_code, 200)
        dashboard = dashboard_response.json()
        self.assertEqual(dashboard["enrolled_course_count"], 1)
        self.assertEqual(dashboard["attendance_summary"], {
            "total": 1,
            "present": 1,
            "absent": 0,
            "late": 0,
            "attendance_rate": 100.0,
        })
        self.assertEqual(dashboard["results_summary"], {
            "total": 1,
            "average_percentage": 90.0,
        })
        self.assertEqual(dashboard["recent_results"][0]["course_code"], "CSE301")
        self.assertEqual(
            [course["course_code"] for course in dashboard["courses"]],
            ["CSE301"],
        )

        attendance_response = self.client.get("/student/attendance/")
        self.assertEqual(attendance_response.status_code, 200)
        attendance = attendance_response.json()
        self.assertEqual(attendance["total_records"], 1)
        self.assertEqual(attendance["attendance"][0]["status"], "present")
        self.assertEqual(attendance["attendance"][0]["course_code"], "CSE301")

        results_response = self.client.get("/student/results/")
        self.assertEqual(results_response.status_code, 200)
        results = results_response.json()
        self.assertEqual(results["total_results"], 1)
        self.assertEqual(results["results"][0]["marks_obtained"], "18.00")
        self.assertEqual(results["results"][0]["percentage"], 90.0)
        self.assertEqual(results["results"][0]["grade"], "A")

        notices_response = self.client.get("/student/notices/")
        self.assertEqual(notices_response.status_code, 200)
        self.assertEqual(
            notices_response.json()["notices"][0]["id"],
            self.notice.id,
        )

        courses_response = self.client.get(
            f"/student/{self.student.student_id}/courses/"
        )
        self.assertEqual(courses_response.status_code, 200)
        self.assertEqual(
            courses_response.json()[0]["schedules"],
            [{
                "day": "Monday",
                "start_time": "10:00",
                "end_time": "11:00",
                "room": "A-101",
            }],
        )

    def test_student_cannot_read_another_students_data(self):
        detail_response = self.client.get(
            f"/student/{self.other_student.student_id}/"
        )
        self.assertEqual(detail_response.status_code, 403)

        courses_response = self.client.get(
            f"/student/{self.other_student.student_id}/courses/"
        )
        self.assertEqual(courses_response.status_code, 403)

        students_response = self.client.get("/student/")
        self.assertEqual(students_response.status_code, 403)

        own_profile_response = self.client.get("/student/me/")
        self.assertEqual(own_profile_response.status_code, 200)
        self.assertEqual(
            own_profile_response.json()["student"]["student_id"],
            self.student.student_id,
        )

        attendance_response = self.client.get("/student/attendance/")
        self.assertEqual(
            [record["status"] for record in attendance_response.json()["attendance"]],
            ["present"],
        )
        results_response = self.client.get("/student/results/")
        self.assertEqual(
            [result["marks_obtained"] for result in results_response.json()["results"]],
            ["18.00"],
        )

    def test_student_attendance_course_summaries_are_private_and_course_wise(self):
        Attendance.objects.create(
            student=self.student,
            course=self.course,
            date=date(2026, 12, 2),
            status="absent",
            marked_by=self.teacher,
        )
        Attendance.objects.create(
            student=self.student,
            course=self.course,
            date=date(2026, 12, 3),
            status="late",
            marked_by=self.teacher,
        )
        second_course = Course.objects.create(
            course_code="CSE302",
            title="Algorithms",
            credits=3,
            semester=3,
            department=self.department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
        )
        no_attendance_course = Course.objects.create(
            course_code="CSE303",
            title="Operating Systems",
            credits=3,
            semester=3,
            department=self.department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
        )
        Enrollment.objects.create(student=self.student, course=second_course)
        Enrollment.objects.create(student=self.student, course=no_attendance_course)
        Attendance.objects.create(
            student=self.student,
            course=second_course,
            date=date(2026, 12, 1),
            status="present",
            marked_by=self.teacher,
        )
        Attendance.objects.create(
            student=self.student,
            course=second_course,
            date=date(2026, 12, 2),
            status="late",
            marked_by=self.teacher,
        )

        response = self.client.get("/student/attendance/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_records"], 5)
        self.assertEqual(len(body["attendance"]), 5)
        self.assertEqual(
            {record["status"] for record in body["attendance"]},
            {"present", "absent", "late"},
        )
        summaries = {
            summary["course_code"]: summary
            for summary in body["course_summaries"]
        }
        self.assertEqual(summaries["CSE301"], {
            "course_id": self.course.id,
            "course_code": "CSE301",
            "course_title": "Data Structures",
            "total_classes": 3,
            "present": 1,
            "absent": 1,
            "late": 1,
            "attendance_percentage": 33.33,
        })
        self.assertEqual(summaries["CSE302"]["total_classes"], 2)
        self.assertEqual(summaries["CSE302"]["present"], 1)
        self.assertEqual(summaries["CSE302"]["late"], 1)
        self.assertEqual(summaries["CSE302"]["attendance_percentage"], 50.0)
        self.assertEqual(summaries["CSE303"]["total_classes"], 0)
        self.assertEqual(summaries["CSE303"]["attendance_percentage"], 0)

    def test_admin_can_list_approve_and_reject_pending_students(self):
        approved_user, approved_profile = self._create_student_profile(
            "pending-approve",
            "SP-300",
            "pending",
        )
        rejected_user, rejected_profile = self._create_student_profile(
            "pending-reject",
            "SP-400",
            "pending",
        )
        approved_profile.student.phone = "555-0123"
        approved_profile.student.academic_year = "2025-2026"
        approved_profile.student.save(update_fields=["phone", "academic_year"])
        admin_client = Client()
        admin_client.force_login(self.admin)

        response = admin_client.get("/admin/pending-students/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_pending"], 2)
        approved_student_data = next(
            student
            for student in response.json()["students"]
            if student["username"] == approved_user.username
        )
        self.assertEqual(approved_student_data["email"], approved_user.email)
        self.assertEqual(approved_student_data["phone"], "555-0123")
        self.assertEqual(approved_student_data["academic_year"], "2025-2026")
        self.assertEqual(approved_student_data["status"], "pending")
        self.assertEqual(
            {student["username"] for student in response.json()["students"]},
            {approved_user.username, rejected_user.username},
        )

        response = admin_client.post(
            f"/admin/approve-student/{approved_user.username}/"
        )
        self.assertEqual(response.status_code, 200)
        approved_profile.refresh_from_db()
        self.assertEqual(approved_profile.status, "approved")

        response = admin_client.post(
            f"/admin/reject-student/{rejected_user.username}/"
        )
        self.assertEqual(response.status_code, 200)
        rejected_profile.refresh_from_db()
        self.assertEqual(rejected_profile.status, "rejected")

    def test_student_approval_endpoints_are_admin_only(self):
        self.assertEqual(
            self.client.get("/admin/pending-students/").status_code,
            403,
        )
        self.assertEqual(
            self.client.post("/admin/approve-student/alex-student/").status_code,
            403,
        )
        self.assertEqual(
            self.client.post("/admin/reject-student/alex-student/").status_code,
            403,
        )

    def test_student_panel_rejects_other_roles_and_unlinked_profiles(self):
        admin_client = Client()
        admin_client.force_login(self.admin)
        admin_response = admin_client.get("/student/me/")
        self.assertEqual(admin_response.status_code, 403)
        self.assertEqual(
            admin_response.json(),
            {"error": "Approved student access required"},
        )

        unlinked_user = User.objects.create_user(
            username="unlinked-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=unlinked_user,
            role="student",
            status="approved",
        )
        unlinked_client = Client()
        unlinked_client.force_login(unlinked_user)
        unlinked_response = unlinked_client.get("/student/me/")
        self.assertEqual(unlinked_response.status_code, 403)
        self.assertEqual(
            unlinked_response.json(),
            {"error": "Student profile not found"},
        )

        login_response = unlinked_client.post(
            "/login/",
            data=json.dumps({
                "username": unlinked_user.username,
                "password": "test-password",
            }),
            content_type="application/json",
        )
        self.assertEqual(login_response.status_code, 403)

    def test_student_panel_read_endpoints_reject_other_methods(self):
        response = self.client.post("/student/me/")
        self.assertEqual(response.status_code, 405)
        self.assertEqual(
            response.json(),
            {"error": "Only GET method is allowed"},
        )


    def test_login_logout_require_csrf_and_work_with_valid_token(self):
        admin = User.objects.create_user(username="csrf-admin", password="test-password")
        UserProfile.objects.create(user=admin, role="admin", status="approved")

        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.get("/login/")  # prime CSRF cookie
        token = csrf_client.cookies["csrftoken"].value

        missing = csrf_client.post(
            "/login/",
            data=json.dumps({"username": "csrf-admin", "password": "test-password"}),
            content_type="application/json",
        )
        self.assertEqual(missing.status_code, 403)

        bad = csrf_client.post(
            "/login/",
            data=json.dumps({"username": "csrf-admin", "password": "test-password"}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN="bad-token",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(bad.status_code, 403)

        ok = csrf_client.post(
            "/login/",
            data=json.dumps({"username": "csrf-admin", "password": "test-password"}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(ok.status_code, 200)
        data = ok.json()
        self.assertEqual(data["message"], "Login successful")
        self.assertEqual(data["username"], "csrf-admin")
        self.assertEqual(data["role"], "admin")

        logout_missing = csrf_client.post("/logout/", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(logout_missing.status_code, 403)

        logout_ok = csrf_client.post(
            "/logout/",
            HTTP_X_CSRFTOKEN=csrf_client.cookies["csrftoken"].value,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(logout_ok.status_code, 200)
        self.assertTrue(logout_ok.json()["success"])

    def test_student_login_requires_approval_and_returns_student_role(self):
        pending_user, pending_profile = self._create_student_profile(
            "login-pending",
            "SP-500",
            "pending",
        )
        login_client = Client()
        pending_response = login_client.post(
            "/login/",
            data=json.dumps({
                "username": pending_user.username,
                "password": "test-password",
            }),
            content_type="application/json",
        )
        self.assertEqual(pending_response.status_code, 403)

        rejected_user, _ = self._create_student_profile(
            "login-rejected",
            "SP-600",
            "rejected",
        )
        rejected_response = login_client.post(
            "/login/",
            data=json.dumps({
                "username": rejected_user.username,
                "password": "test-password",
            }),
            content_type="application/json",
        )
        self.assertEqual(rejected_response.status_code, 403)

        admin_client = Client()
        admin_client.force_login(self.admin)
        admin_client.post(f"/admin/approve-student/{pending_user.username}/")
        pending_profile.refresh_from_db()

        approved_response = login_client.post(
            "/login/",
            data=json.dumps({
                "username": pending_user.username,
                "password": "test-password",
            }),
            content_type="application/json",
        )
        self.assertEqual(approved_response.status_code, 200)
        self.assertEqual(approved_response.json()["role"], "student")
        self.assertEqual(
            login_client.get("/student/me/").status_code,
            200,
        )


class TeacherApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.admin,
            role="admin",
            status="approved",
        )
        self.teacher_user = User.objects.create_user(
            username="teacher",
            email="old@example.com",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.teacher_user,
            role="teacher",
            status="approved",
        )
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Old Name",
            email="old@example.com",
            phone="111",
            gender="other",
            employee_id="T-200",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
            experience=2,
        )
        self.client.login(username="admin", password="test-password")

    def teacher_payload(self):
        return {
            "username": "new-teacher",
            "password": "Z9!kL2@pQ7#vM4$x",
            "email": "new@example.com",
            "full_name": "New Teacher",
            "phone": "222",
            "date_of_birth": "1985-04-12",
            "gender": "female",
            "employee_id": "T-201",
            "department": "EEE",
            "designation": "Professor",
            "qualification": "PhD",
            "experience": 8,
            "join_date": "2020-09-01",
            "status": "active",
        }

    def test_create_teacher_creates_approved_account_and_profile(self):
        payload = self.teacher_payload()

        response = self.client.post(
            "/admin/teachers/create/",
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["success"])
        self.assertNotIn("password", response.json())
        user = User.objects.get(username=payload["username"])
        profile = UserProfile.objects.get(user=user)
        teacher = Teacher.objects.get(user=user)
        self.assertEqual(profile.role, "teacher")
        self.assertEqual(profile.status, "approved")
        self.assertTrue(user.check_password(payload["password"]))
        self.assertEqual(teacher.full_name, payload["full_name"])
        self.assertEqual(teacher.date_of_birth.isoformat(), payload["date_of_birth"])
        self.assertEqual(teacher.join_date.isoformat(), payload["join_date"])
        self.assertEqual(teacher.status, "active")

    def test_create_teacher_rejects_duplicate_username_email_and_employee_id(self):
        duplicate_cases = (
            ("username", "teacher", "Username already exists"),
            ("email", "old@example.com", "Email already exists"),
            ("employee_id", "T-200", "Employee ID already exists"),
        )

        for field_name, value, expected_error in duplicate_cases:
            with self.subTest(field=field_name):
                payload = self.teacher_payload()
                payload[field_name] = value
                response = self.client.post(
                    "/admin/teachers/create/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": expected_error})
                self.assertFalse(
                    User.objects.filter(username="new-teacher").exists()
                )

    def test_create_teacher_rejects_invalid_values_and_password(self):
        invalid_payloads = (
            ({"gender": "unknown"}, "Invalid gender"),
            ({"status": "pending"}, "Invalid status"),
            ({"email": "not-an-email"}, None),
            ({"date_of_birth": "12/04/1985"}, "date_of_birth must use YYYY-MM-DD format"),
            ({"experience": -1}, "Experience must be a non-negative integer"),
            ({"password": "123"}, "Password is invalid: "),
        )

        for changes, expected_error in invalid_payloads:
            with self.subTest(changes=changes):
                payload = self.teacher_payload()
                payload.update(changes)
                response = self.client.post(
                    "/admin/teachers/create/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                if expected_error is None:
                    self.assertIn("email:", response.json()["error"])
                elif expected_error.endswith(": "):
                    self.assertIn(expected_error, response.json()["error"])
                else:
                    self.assertEqual(response.json(), {"error": expected_error})

    def test_create_teacher_rejects_malformed_and_non_object_json(self):
        for body in ("{", "[]"):
            with self.subTest(body=body):
                response = self.client.post(
                    "/admin/teachers/create/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

    def test_create_teacher_requires_admin(self):
        payload = self.teacher_payload()
        self.client.logout()

        response = self.client.post(
            "/admin/teachers/create/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)

        self.client.login(username="teacher", password="test-password")
        response = self.client.post(
            "/admin/teachers/create/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

    def test_delete_teacher_succeeds_and_requires_admin(self):
        department = Department.objects.create(name="Computer Science", code="CSE")
        student = Student.objects.create(
            name="Course Student",
            student_id="S-DELETE-TEACHER",
            department="CSE",
        )
        course = Course.objects.create(
            course_code="CSE-DELETE",
            title="Preserved Course",
            credits=3,
            semester=1,
            department=department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
            assigned_teacher=self.teacher,
        )
        schedule = ClassSchedule.objects.create(
            course=course,
            day="Monday",
            start_time=time(10, 0),
            end_time=time(11, 0),
            room="A-101",
        )
        attendance = Attendance.objects.create(
            student=student,
            course=course,
            date=date(2026, 12, 1),
            status="present",
            marked_by=self.teacher,
        )
        result = Result.objects.create(
            student=student,
            course=course,
            exam_type="Midterm",
            marks_obtained=Decimal("18.00"),
            total_marks=Decimal("20.00"),
            exam_date=date(2026, 12, 2),
            created_by=self.teacher,
        )
        notice = Notice.objects.create(
            title="Preserved Notice",
            message="Created by the teacher",
            created_by=self.teacher_user,
        )

        response = self.client.delete("/admin/teachers/teacher/delete/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "success": True,
            "message": "Teacher deactivated successfully",
            "username": "teacher",
        })
        self.teacher.refresh_from_db()
        self.assertEqual(self.teacher.status, "inactive")
        self.assertTrue(User.objects.filter(pk=self.teacher_user.pk).exists())
        self.assertTrue(UserProfile.objects.filter(user=self.teacher_user).exists())
        self.assertTrue(Attendance.objects.filter(pk=attendance.pk, marked_by=self.teacher).exists())
        self.assertTrue(Result.objects.filter(pk=result.pk, created_by=self.teacher).exists())
        course.refresh_from_db()
        self.assertEqual(course.assigned_teacher_id, self.teacher.pk)
        self.assertTrue(ClassSchedule.objects.filter(pk=schedule.pk, course=course).exists())
        self.assertTrue(Notice.objects.filter(pk=notice.pk, created_by=self.teacher_user).exists())

        repeated_response = self.client.delete("/admin/teachers/teacher/delete/")
        self.assertEqual(repeated_response.status_code, 200)
        self.assertEqual(repeated_response.json(), response.json())

        self.client.logout()
        self.client.login(username="teacher", password="test-password")
        teacher_api_response = self.client.get("/teacher/courses/")
        self.assertEqual(teacher_api_response.status_code, 403)

        self.client.logout()
        response = self.client.delete("/admin/teachers/teacher/delete/")
        self.assertEqual(response.status_code, 401)

    def test_search_teachers_combines_search_and_filters(self):
        response = self.client.get(
            "/admin/teachers/search/",
            {
                "search": "Old",
                "department": "CSE",
                "designation": "Lecturer",
                "status": "active",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_teachers"], 1)
        self.assertEqual(response.json()["teachers"][0]["username"], "teacher")
        self.assertIn("join_date", response.json()["teachers"][0])

    def test_update_teacher(self):
        response = self.client.put(
            "/admin/teachers/teacher/update/",
            data=json.dumps({
                "full_name": "New Name",
                "email": "new@example.com",
                "experience": 5,
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.teacher.refresh_from_db()
        self.teacher_user.refresh_from_db()
        self.assertEqual(self.teacher.full_name, "New Name")
        self.assertEqual(self.teacher.email, "new@example.com")
        self.assertEqual(self.teacher.experience, 5)
        self.assertEqual(self.teacher_user.email, "new@example.com")

    def test_update_teacher_rejects_invalid_experience(self):
        response = self.client.put(
            "/admin/teachers/teacher/update/",
            data=json.dumps({"experience": -1}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)

    def test_teacher_can_change_own_password(self):
        self.client.logout()
        self.client.login(username="teacher", password="test-password")
        new_password = "Z9!kL2@pQ7#vM4$x"

        response = self.client.post(
            "/teacher/password/change/",
            data=json.dumps({
                "current_password": "test-password",
                "new_password": new_password,
                "confirm_password": new_password,
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])
        self.assertNotIn("password", response.json())
        self.teacher_user.refresh_from_db()
        self.assertTrue(self.teacher_user.check_password(new_password))

    def test_teacher_password_change_rejects_invalid_credentials_and_input(self):
        self.client.logout()
        self.client.login(username="teacher", password="test-password")
        cases = (
            (
                {
                    "current_password": "incorrect",
                    "new_password": "Z9!kL2@pQ7#vM4$x",
                    "confirm_password": "Z9!kL2@pQ7#vM4$x",
                },
                "Current password is incorrect",
            ),
            (
                {
                    "current_password": "test-password",
                    "new_password": "Z9!kL2@pQ7#vM4$x",
                    "confirm_password": "different",
                },
                "New passwords do not match",
            ),
        )

        for payload, expected_error in cases:
            with self.subTest(expected_error=expected_error):
                response = self.client.post(
                    "/teacher/password/change/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": expected_error})

    def test_teacher_password_change_enforces_password_validators(self):
        self.client.logout()
        self.client.login(username="teacher", password="test-password")

        response = self.client.post(
            "/teacher/password/change/",
            data=json.dumps({
                "current_password": "test-password",
                "new_password": "123",
                "confirm_password": "123",
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertTrue(
            response.json()["error"].startswith("New password is invalid:")
        )

    def test_password_change_rejects_admin_and_unauthenticated_requests(self):
        payload = {
            "current_password": "test-password",
            "new_password": "Z9!kL2@pQ7#vM4$x",
            "confirm_password": "Z9!kL2@pQ7#vM4$x",
        }
        response = self.client.post(
            "/teacher/password/change/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

        self.client.logout()
        response = self.client.post(
            "/teacher/password/change/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)


class DepartmentApiTests(TestCase):
    def setUp(self):
        admin = User.objects.create_user(
            username="admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=admin,
            role="admin",
            status="approved",
        )
        self.department = Department.objects.create(
            name="Existing Department",
            code="EXIST",
        )
        self.client.login(username="admin", password="test-password")

    def department_payload(self):
        return {
            "name": "New Department",
            "code": "NEW",
            "description": "A department description",
            "head_of_department": "New Head",
            "status": "inactive",
        }

    def test_create_department_saves_all_fields_and_status(self):
        payload = self.department_payload()

        response = self.client.post(
            "/admin/departments/create/",
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        department = Department.objects.get(code="NEW")
        self.assertEqual(department.name, payload["name"])
        self.assertEqual(department.description, payload["description"])
        self.assertEqual(
            department.head_of_department,
            payload["head_of_department"],
        )
        self.assertEqual(department.status, "inactive")
        self.assertEqual(response.json()["department"]["status"], "inactive")

    def test_create_department_rejects_non_object_and_invalid_json(self):
        for body in ("[]", "{"):
            with self.subTest(body=body):
                response = self.client.post(
                    "/admin/departments/create/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json())

    def test_create_department_rejects_duplicate_name_and_code(self):
        duplicate_cases = (
            ({"name": "existing department"}, "Department name already exists"),
            ({"code": "exist"}, "Department code already exists"),
        )

        for changes, expected_error in duplicate_cases:
            with self.subTest(changes=changes):
                payload = self.department_payload()
                payload.update(changes)
                response = self.client.post(
                    "/admin/departments/create/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": expected_error})

    def test_create_department_rejects_non_string_fields(self):
        fields = ("name", "code", "description", "head_of_department", "status")
        invalid_values = (1, True, [], {}, None)

        for field in fields:
            for value in invalid_values:
                with self.subTest(field=field, value=value):
                    payload = self.department_payload()
                    payload[field] = value
                    response = self.client.post(
                        "/admin/departments/create/",
                        data=json.dumps(payload),
                        content_type="application/json",
                    )

                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(
                        response.json(),
                        {"error": f"{field} must be a string"},
                    )

    def test_create_department_rejects_missing_required_and_invalid_values(self):
        cases = (
            ({"name": "  "}, "Department name and code are required"),
            ({"code": " "}, "Department name and code are required"),
            ({"code": "C" * 21}, "code must be 20 characters or fewer"),
            ({"name": "N" * 101}, "name must be 100 characters or fewer"),
            ({"head_of_department": "H" * 101}, "head_of_department must be 100 characters or fewer"),
            ({"status": "pending"}, "Status must be active or inactive"),
        )

        for changes, expected_error in cases:
            with self.subTest(changes=changes):
                payload = self.department_payload()
                payload.update(changes)
                response = self.client.post(
                    "/admin/departments/create/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": expected_error})

    def test_list_departments_returns_backend_fields(self):
        response = self.client.get("/admin/departments/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_departments"], 1)
        department = response.json()["departments"][0]
        self.assertEqual(department["id"], self.department.id)
        self.assertEqual(department["code"], "EXIST")
        self.assertEqual(department["head_of_department"], "")
        self.assertEqual(department["status"], "active")
        self.assertIn("description", department)
        self.assertIn("created_at", department)

    def test_search_departments_combines_search_and_status_filter(self):
        inactive = Department.objects.create(
            name="Inactive Existing",
            code="INACT",
            head_of_department="Inactive Head",
            status="inactive",
        )
        response = self.client.get(
            "/admin/departments/search/",
            {"search": "Existing", "status": "inactive"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_departments"], 1)
        department = response.json()["departments"][0]
        self.assertEqual(department["id"], inactive.id)
        self.assertEqual(department["status"], "inactive")
        self.assertIn("description", department)
        self.assertIn("created_at", department)

    def test_department_details_returns_all_fields(self):
        response = self.client.get(
            f"/admin/departments/{self.department.id}/"
        )

        self.assertEqual(response.status_code, 200)
        department = response.json()["department"]
        self.assertEqual(department["id"], self.department.id)
        self.assertEqual(department["name"], self.department.name)
        self.assertEqual(department["code"], self.department.code)
        self.assertEqual(department["head_of_department"], "")
        self.assertEqual(department["status"], "active")
        self.assertIn("description", department)
        self.assertIn("created_at", department)

    def test_department_endpoints_require_admin(self):
        teacher = User.objects.create_user(
            username="department-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher,
            role="teacher",
            status="approved",
        )
        self.client.logout()
        endpoints = (
            ("get", "/admin/departments/"),
            ("get", "/admin/departments/search/"),
            ("get", f"/admin/departments/{self.department.id}/"),
            ("post", "/admin/departments/create/"),
            ("put", f"/admin/departments/{self.department.id}/update/"),
            ("delete", f"/admin/departments/{self.department.id}/delete/"),
        )

        for method, path in endpoints:
            with self.subTest(method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data="{}",
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 401)

        self.client.login(username="department-teacher", password="test-password")
        for method, path in endpoints:
            with self.subTest(role="teacher", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data="{}",
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 403)

    def test_update_department_saves_all_editable_fields(self):
        response = self.client.put(
            f"/admin/departments/{self.department.id}/update/",
            data=json.dumps({
                "name": "Updated Department",
                "code": "upd",
                "description": "Updated description",
                "head_of_department": "Updated Head",
                "status": "inactive",
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.department.refresh_from_db()
        self.assertEqual(self.department.name, "Updated Department")
        self.assertEqual(self.department.code, "UPD")
        self.assertEqual(self.department.description, "Updated description")
        self.assertEqual(self.department.head_of_department, "Updated Head")
        self.assertEqual(self.department.status, "inactive")

    def test_update_department_rejects_duplicate_fields_and_max_lengths(self):
        Department.objects.create(name="Another Department", code="ANOTHER")
        cases = (
            ({"name": "Another Department"}, "Department name already exists"),
            ({"code": "another"}, "Department code already exists"),
            ({"name": "N" * 101}, "name must be 100 characters or fewer"),
            ({"code": "C" * 21}, "code must be 20 characters or fewer"),
            ({"head_of_department": "H" * 101}, "head_of_department must be 100 characters or fewer"),
            ({"status": "pending"}, "Status must be active or inactive"),
        )

        for changes, expected_error in cases:
            with self.subTest(changes=changes):
                response = self.client.put(
                    f"/admin/departments/{self.department.id}/update/",
                    data=json.dumps(changes),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": expected_error})

    def test_update_department_rejects_non_object_json(self):
        non_object_values = ([], "department", 1, True, None)

        for value in non_object_values:
            with self.subTest(value=value):
                response = self.client.put(
                    f"/admin/departments/{self.department.id}/update/",
                    data=json.dumps(value),
                    content_type="application/json",
                )

                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    response.json(),
                    {"error": "JSON data must be an object"},
                )

    def test_update_department_rejects_non_string_fields(self):
        fields = (
            "name",
            "code",
            "description",
            "head_of_department",
            "status",
        )
        invalid_values = (1, True, [], {}, None)

        for field in fields:
            for value in invalid_values:
                with self.subTest(field=field, value=value):
                    response = self.client.put(
                        f"/admin/departments/{self.department.id}/update/",
                        data=json.dumps({field: value}),
                        content_type="application/json",
                    )

                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(
                        response.json(),
                        {"error": f"{field} must be a string"},
                    )

    def test_update_department_rejects_malformed_json(self):
        response = self.client.put(
            f"/admin/departments/{self.department.id}/update/",
            data="{",
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": "Invalid JSON data"})

    def test_delete_department_succeeds_without_related_courses(self):
        response = self.client.delete(
            f"/admin/departments/{self.department.id}/delete/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "success": True,
                "message": "Department deleted successfully",
            },
        )
        self.assertFalse(
            Department.objects.filter(id=self.department.id).exists()
        )

    def test_delete_department_rejects_department_with_courses(self):
        Course.objects.create(
            course_code="EXIST-1",
            title="Protected Course",
            credits=3,
            semester=1,
            department=self.department,
            instructor_name="Instructor",
        )

        response = self.client.delete(
            f"/admin/departments/{self.department.id}/delete/",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.json(),
            {
                "error": (
                    "Department cannot be deleted because it has related courses"
                )
            },
        )
        self.assertTrue(
            Department.objects.filter(id=self.department.id).exists()
        )


class CourseApiTests(TestCase):
    def setUp(self):
        admin = User.objects.create_user(
            username="course-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=admin,
            role="admin",
            status="approved",
        )
        self.department = Department.objects.create(
            name="Computer Science",
            code="CSE",
            status="active",
        )
        self.client.login(username="course-admin", password="test-password")

    def course_payload(self, **overrides):
        payload = {
            "course_code": "CSE301",
            "title": "Data Structures",
            "credits": 3,
            "semester": 3,
            "department_id": self.department.id,
            "description": "Core data structures",
            "instructor_name": "A. Instructor",
            "instructor_email": "instructor@example.com",
        }
        payload.update(overrides)
        return payload

    def create_course(self, **overrides):
        payload = self.course_payload(**overrides)
        return Course.objects.create(
            course_code=payload["course_code"],
            title=payload["title"],
            credits=payload["credits"],
            semester=payload["semester"],
            department_id=payload["department_id"],
            description=payload["description"],
            instructor_name=payload["instructor_name"],
            instructor_email=payload["instructor_email"],
        )

    def create_assignable_teacher(self, username, full_name, email, **overrides):
        user = User.objects.create_user(
            username=username,
            password="test-password",
            is_active=overrides.get("user_is_active", True),
        )
        UserProfile.objects.create(
            user=user,
            role="teacher",
            status=overrides.get("profile_status", "approved"),
        )
        return Teacher.objects.create(
            user=user,
            full_name=full_name,
            email=email,
            phone="555-0101",
            gender="female",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
            status=overrides.get("status", "active"),
        )

    def test_course_endpoints_require_admin_role(self):
        course = self.create_course()
        endpoints = (
            ("get", "/admin/courses/"),
            ("get", "/admin/courses/search/"),
            ("get", f"/admin/courses/{course.id}/"),
            ("post", "/admin/courses/create/"),
            ("put", f"/admin/courses/{course.id}/update/"),
            ("delete", f"/admin/courses/{course.id}/delete/"),
        )

        self.client.logout()
        for method, path in endpoints:
            with self.subTest(role="anonymous", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data=json.dumps(self.course_payload()),
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 401)

        teacher = User.objects.create_user(
            username="course-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher,
            role="teacher",
            status="approved",
        )
        self.client.login(username="course-teacher", password="test-password")
        for method, path in endpoints:
            with self.subTest(role="teacher", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data=json.dumps(self.course_payload()),
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 403)

    def test_list_and_details_return_the_same_complete_course_shape(self):
        course = self.create_course()

        list_response = self.client.get("/admin/courses/")
        detail_response = self.client.get(f"/admin/courses/{course.id}/")

        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(detail_response.status_code, 200)
        listed_course = list_response.json()["courses"][0]
        detailed_course = detail_response.json()["course"]
        expected_fields = {
            "id",
            "course_code",
            "title",
            "credits",
            "semester",
            "department_id",
            "department_name",
            "department_code",
            "description",
            "instructor_name",
            "instructor_email",
            "assigned_teacher_id",
        }
        self.assertEqual(set(listed_course), expected_fields)
        self.assertEqual(detailed_course, listed_course)
        self.assertEqual(list_response.json()["total_courses"], 1)

    def test_create_course_saves_and_returns_all_fields(self):
        response = self.client.post(
            "/admin/courses/create/",
            data=json.dumps(self.course_payload(course_code=" cse302 ")),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        course = Course.objects.get(course_code="CSE302")
        self.assertEqual(course.department_id, self.department.id)
        self.assertEqual(course.instructor_email, "instructor@example.com")
        self.assertEqual(
            response.json()["course"]["department_code"],
            self.department.code,
        )
        self.assertEqual(response.json()["course"]["description"], course.description)
        self.assertEqual(response.json()["course"]["instructor_email"], course.instructor_email)

    def test_create_course_assigns_active_approved_teacher_and_syncs_instructor(self):
        teacher = self.create_assignable_teacher(
            "assigned-course-teacher",
            "Assigned Teacher",
            "assigned@example.com",
        )
        self.create_assignable_teacher(
            "inactive-list-teacher",
            "Inactive List Teacher",
            "inactive-list@example.com",
            status="inactive",
        )
        self.create_assignable_teacher(
            "pending-list-teacher",
            "Pending List Teacher",
            "pending-list@example.com",
            profile_status="pending",
        )
        teacher_payload = self.course_payload(
            course_code="CSE390",
            assigned_teacher_id=teacher.id,
        )
        teacher_payload.pop("instructor_name")
        teacher_payload.pop("instructor_email")

        response = self.client.post(
            "/admin/courses/create/",
            data=json.dumps(teacher_payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        course = Course.objects.get(course_code="CSE390")
        self.assertEqual(course.assigned_teacher, teacher)
        self.assertEqual(course.instructor_name, teacher.full_name)
        self.assertEqual(course.instructor_email, teacher.email)
        self.assertEqual(response.json()["course"]["assigned_teacher_id"], teacher.id)
        teachers_response = self.client.get(
            "/admin/teachers/search/?status=active&assignable=true"
        )
        self.assertEqual(teachers_response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in teachers_response.json()["teachers"]],
            [teacher.id],
        )
        self.assertEqual(
            teachers_response.json()["teachers"][0]["email"],
            teacher.email,
        )

    def test_update_course_changes_and_clears_teacher_assignment(self):
        first_teacher = self.create_assignable_teacher(
            "first-course-teacher",
            "First Teacher",
            "first@example.com",
        )
        second_teacher = self.create_assignable_teacher(
            "second-course-teacher",
            "Second Teacher",
            "second@example.com",
        )
        course = self.create_course()

        assigned = self.client.put(
            f"/admin/courses/{course.id}/update/",
            data=json.dumps({"assigned_teacher_id": first_teacher.id}),
            content_type="application/json",
        )
        self.assertEqual(assigned.status_code, 200)
        course.refresh_from_db()
        self.assertEqual(course.assigned_teacher, first_teacher)
        self.assertEqual(course.instructor_name, first_teacher.full_name)
        self.assertEqual(course.instructor_email, first_teacher.email)

        changed = self.client.put(
            f"/admin/courses/{course.id}/update/",
            data=json.dumps({"assigned_teacher_id": second_teacher.id}),
            content_type="application/json",
        )
        self.assertEqual(changed.status_code, 200)
        course.refresh_from_db()
        self.assertEqual(course.assigned_teacher, second_teacher)
        self.assertEqual(course.instructor_name, second_teacher.full_name)
        self.assertEqual(course.instructor_email, second_teacher.email)

        cleared = self.client.put(
            f"/admin/courses/{course.id}/update/",
            data=json.dumps({"assigned_teacher_id": None}),
            content_type="application/json",
        )
        self.assertEqual(cleared.status_code, 200)
        course.refresh_from_db()
        self.assertIsNone(course.assigned_teacher)
        self.assertEqual(course.instructor_name, "")
        self.assertEqual(course.instructor_email, "")

    def test_course_assignment_rejects_missing_inactive_or_unapproved_teacher(self):
        inactive_teacher = self.create_assignable_teacher(
            "inactive-course-teacher",
            "Inactive Teacher",
            "inactive@example.com",
            status="inactive",
        )
        pending_teacher = self.create_assignable_teacher(
            "pending-course-teacher",
            "Pending Teacher",
            "pending@example.com",
            profile_status="pending",
        )
        inactive_user_teacher = self.create_assignable_teacher(
            "inactive-user-course-teacher",
            "Inactive User Teacher",
            "inactive-user@example.com",
            user_is_active=False,
        )
        current_teacher = self.create_assignable_teacher(
            "current-course-teacher",
            "Current Teacher",
            "current@example.com",
        )
        course = self.create_course()
        course.assigned_teacher = current_teacher
        course.save()

        for teacher_id in (
            999999,
            inactive_teacher.id,
            pending_teacher.id,
            inactive_user_teacher.id,
        ):
            with self.subTest(teacher_id=teacher_id):
                response = self.client.post(
                    "/admin/courses/create/",
                    data=json.dumps(self.course_payload(
                        course_code=f"CSE{teacher_id}",
                        assigned_teacher_id=teacher_id,
                    )),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], "assigned_teacher_id")

                update_response = self.client.put(
                    f"/admin/courses/{course.id}/update/",
                    data=json.dumps({"assigned_teacher_id": teacher_id}),
                    content_type="application/json",
                )
                self.assertEqual(update_response.status_code, 400)
                self.assertEqual(
                    update_response.json()["field"],
                    "assigned_teacher_id",
                )

        course.refresh_from_db()
        self.assertEqual(course.assigned_teacher, current_teacher)

    def test_update_course_updates_fields_and_returns_consistent_shape(self):
        course = self.create_course()
        payload = {
            "course_code": "cse303",
            "title": "Algorithms",
            "credits": 4,
            "semester": 5,
            "department_id": self.department.id,
            "description": "Algorithm design",
            "instructor_name": "B. Instructor",
            "instructor_email": "b@example.com",
        }

        response = self.client.put(
            f"/admin/courses/{course.id}/update/",
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        course.refresh_from_db()
        self.assertEqual(course.course_code, "CSE303")
        self.assertEqual(course.title, "Algorithms")
        self.assertEqual(course.credits, 4)
        self.assertEqual(course.semester, 5)
        self.assertEqual(course.instructor_email, "b@example.com")
        self.assertEqual(
            set(response.json()["course"]),
            set(self.client.get("/admin/courses/").json()["courses"][0]),
        )

    def test_create_rejects_malformed_non_object_and_missing_json_fields(self):
        for body in ("{", "[]", "null", "1", '"course"'):
            with self.subTest(body=body):
                response = self.client.post(
                    "/admin/courses/create/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json())

        required_fields = (
            "course_code",
            "title",
            "credits",
            "semester",
            "department_id",
            "instructor_name",
        )
        for field in required_fields:
            with self.subTest(missing_field=field):
                payload = self.course_payload()
                payload.pop(field)
                response = self.client.post(
                    "/admin/courses/create/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], field)

    def test_create_rejects_empty_required_values(self):
        blank_values = (
            ("course_code", ""),
            ("title", "   "),
            ("instructor_name", ""),
            ("credits", 0),
            ("semester", 0),
            ("department_id", 0),
        )
        for field, value in blank_values:
            with self.subTest(field=field):
                response = self.client.post(
                    "/admin/courses/create/",
                    data=json.dumps(self.course_payload(**{field: value})),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], field)

    def test_create_rejects_wrong_field_types(self):
        string_fields = (
            "course_code",
            "title",
            "description",
            "instructor_name",
            "instructor_email",
        )
        invalid_string_values = (1, True, [], {}, None)
        for field in string_fields:
            for value in invalid_string_values:
                with self.subTest(field=field, value=value):
                    response = self.client.post(
                        "/admin/courses/create/",
                        data=json.dumps(self.course_payload(**{field: value})),
                        content_type="application/json",
                    )
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json()["field"], field)

        integer_fields = ("credits", "semester", "department_id")
        invalid_integer_values = ("3", 3.0, True, [], {}, None)
        for field in integer_fields:
            for value in invalid_integer_values:
                with self.subTest(field=field, value=value):
                    response = self.client.post(
                        "/admin/courses/create/",
                        data=json.dumps(self.course_payload(**{field: value})),
                        content_type="application/json",
                    )
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json()["field"], field)

    def test_create_and_update_validate_lengths_email_and_duplicate_codes(self):
        length_cases = (
            ("course_code", "C" * 21),
            ("title", "T" * 101),
            ("instructor_name", "I" * 101),
            ("instructor_email", f"{'a' * 246}@example.com"),
        )
        for field, value in length_cases:
            with self.subTest(field=field):
                response = self.client.post(
                    "/admin/courses/create/",
                    data=json.dumps(self.course_payload(**{field: value})),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], field)

        response = self.client.post(
            "/admin/courses/create/",
            data=json.dumps(self.course_payload(instructor_email="not-an-email")),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field"], "instructor_email")

        existing = self.create_course()
        duplicate_create = self.client.post(
            "/admin/courses/create/",
            data=json.dumps(self.course_payload(course_code="cse301")),
            content_type="application/json",
        )
        self.assertEqual(duplicate_create.status_code, 400)
        self.assertEqual(duplicate_create.json()["field"], "course_code")

        other = self.create_course(course_code="CSE302")
        duplicate_update = self.client.put(
            f"/admin/courses/{other.id}/update/",
            data=json.dumps({"course_code": "cse301"}),
            content_type="application/json",
        )
        self.assertEqual(duplicate_update.status_code, 400)
        self.assertEqual(duplicate_update.json()["field"], "course_code")

        same_code_update = self.client.put(
            f"/admin/courses/{existing.id}/update/",
            data=json.dumps({"course_code": "cse301"}),
            content_type="application/json",
        )
        self.assertEqual(same_code_update.status_code, 200)

    def test_update_rejects_non_object_wrong_types_and_empty_payload(self):
        course = self.create_course()
        for body in ("{", "[]", "null", "1"):
            with self.subTest(body=body):
                response = self.client.put(
                    f"/admin/courses/{course.id}/update/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

        empty_update = self.client.put(
            f"/admin/courses/{course.id}/update/",
            data="{}",
            content_type="application/json",
        )
        self.assertEqual(empty_update.status_code, 400)

        for field, value in (
            ("course_code", None),
            ("title", 42),
            ("description", []),
            ("credits", True),
            ("semester", 0),
            ("department_id", "1"),
            ("instructor_name", {}),
            ("instructor_email", "invalid"),
        ):
            with self.subTest(field=field, value=value):
                response = self.client.put(
                    f"/admin/courses/{course.id}/update/",
                    data=json.dumps({field: value}),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], field)

    def test_create_and_update_require_existing_active_department(self):
        inactive = Department.objects.create(
            name="Inactive Department",
            code="INACT",
            status="inactive",
        )

        for department_id in (999999, inactive.id):
            with self.subTest(operation="create", department_id=department_id):
                response = self.client.post(
                    "/admin/courses/create/",
                    data=json.dumps(
                        self.course_payload(department_id=department_id)
                    ),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], "department_id")

        course = self.create_course()
        update_response = self.client.put(
            f"/admin/courses/{course.id}/update/",
            data=json.dumps({"department_id": inactive.id}),
            content_type="application/json",
        )
        self.assertEqual(update_response.status_code, 400)
        self.assertEqual(update_response.json()["field"], "department_id")

    def test_search_supports_combined_filters_and_validates_parameters(self):
        other_department = Department.objects.create(
            name="Electrical Engineering",
            code="EEE",
        )
        matching = self.create_course()
        self.create_course(
            course_code="EEE301",
            title="Graph Structures",
            department_id=other_department.id,
        )

        response = self.client.get(
            "/admin/courses/search/",
            {
                "search": "Data Structures",
                "department": str(self.department.id),
                "semester": "3",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_courses"], 1)
        result = response.json()["courses"][0]
        self.assertEqual(result["id"], matching.id)
        self.assertEqual(result["department_id"], self.department.id)
        self.assertEqual(result["department_code"], self.department.code)
        self.assertIn("description", result)
        self.assertIn("instructor_email", result)

        for params, field in (
            ({"department": "invalid"}, "department"),
            ({"department": "999999"}, "department"),
            ({"semester": "0"}, "semester"),
            ({"semester": "term"}, "semester"),
        ):
            with self.subTest(params=params):
                invalid_response = self.client.get(
                    "/admin/courses/search/",
                    params,
                )
                self.assertEqual(invalid_response.status_code, 400)
                self.assertEqual(invalid_response.json()["field"], field)

    def test_delete_removes_course_and_cascades_to_related_records(self):
        course = self.create_course()
        student = Student.objects.create(
            name="Enrolled Student",
            student_id="ST-3001",
            department="CSE",
            semester=3,
        )
        enrollment = Enrollment.objects.create(student=student, course=course)
        schedule = ClassSchedule.objects.create(
            course=course,
            day="Monday",
            start_time=time(9, 0),
            end_time=time(10, 0),
            room="A101",
        )

        response = self.client.delete(
            f"/admin/courses/{course.id}/delete/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["success"], True)
        self.assertFalse(Course.objects.filter(id=course.id).exists())
        self.assertFalse(Enrollment.objects.filter(id=enrollment.id).exists())
        self.assertFalse(ClassSchedule.objects.filter(id=schedule.id).exists())

    def test_admin_can_view_course_student_roster(self):
        course = self.create_course()
        student = Student.objects.create(
            name="Enrolled Student",
            student_id="ST-3101",
            department="CSE",
            email="enrolled@example.com",
            phone="555-0101",
            semester=3,
        )
        Enrollment.objects.create(student=student, course=course)

        response = self.client.get(
            f"/admin/courses/{course.id}/students/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "success": True,
            "course_id": course.id,
            "total_students": 1,
            "students": [{
                "student_id": "ST-3101",
                "name": "Enrolled Student",
                "email": "enrolled@example.com",
                "phone": "555-0101",
                "department": "CSE",
                "semester": 3,
                "status": "active",
            }],
        })

    def test_admin_can_assign_students_and_duplicate_assignment_is_idempotent(self):
        course = self.create_course()
        students = [
            Student.objects.create(
                name=f"Student {number}",
                student_id=f"ST-32{number}",
                department="CSE",
                semester=3,
            )
            for number in (1, 2)
        ]
        payload = json.dumps({
            "student_ids": [student.student_id for student in students],
        })
        endpoint = f"/admin/courses/{course.id}/students/"

        response = self.client.post(
            endpoint,
            data=payload,
            content_type="application/json",
        )
        duplicate_response = self.client.post(
            endpoint,
            data=payload,
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["assigned_student_ids"],
            [student.student_id for student in students],
        )
        self.assertEqual(duplicate_response.status_code, 200)
        self.assertEqual(
            duplicate_response.json()["already_enrolled_student_ids"],
            [student.student_id for student in students],
        )
        self.assertEqual(
            Enrollment.objects.filter(course=course).count(),
            len(students),
        )

    def test_course_student_assignment_validates_ids_and_resources(self):
        course = self.create_course()
        valid_student = Student.objects.create(
            name="Valid Student",
            student_id="ST-3002",
            department="CSE",
            semester=3,
        )
        endpoint = f"/admin/courses/{course.id}/students/"

        invalid_id = self.client.post(
            endpoint,
            data=json.dumps({"student_ids": [123]}),
            content_type="application/json",
        )
        missing_student = self.client.post(
            endpoint,
            data=json.dumps({"student_ids": ["ST-MISSING"]}),
            content_type="application/json",
        )
        partial_assignment = self.client.post(
            endpoint,
            data=json.dumps({
                "student_ids": [valid_student.student_id, "ST-MISSING"],
            }),
            content_type="application/json",
        )
        missing_course = self.client.post(
            "/admin/courses/999999/students/",
            data=json.dumps({"student_ids": ["ST-MISSING"]}),
            content_type="application/json",
        )

        self.assertEqual(invalid_id.status_code, 400)
        self.assertEqual(
            invalid_id.json()["error"],
            "Each student ID must be a non-empty string.",
        )
        self.assertEqual(missing_student.status_code, 404)
        self.assertEqual(missing_student.json()["student_id"], "ST-MISSING")
        self.assertEqual(partial_assignment.status_code, 404)
        self.assertEqual(missing_course.status_code, 404)
        self.assertFalse(Enrollment.objects.filter(course=course).exists())

    def test_admin_can_remove_student_from_course(self):
        course = self.create_course()
        student = Student.objects.create(
            name="Removable Student",
            student_id="ST-3301",
            department="CSE",
            semester=3,
        )
        enrollment = Enrollment.objects.create(student=student, course=course)

        response = self.client.delete(
            f"/admin/courses/{course.id}/students/{student.student_id}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "success": True,
                "message": "Student removed from course successfully.",
                "student_id": student.student_id,
            },
        )
        self.assertFalse(Enrollment.objects.filter(id=enrollment.id).exists())

    def test_course_student_management_is_admin_only_and_returns_missing_resources(self):
        course = self.create_course()
        student = Student.objects.create(
            name="Protected Student",
            student_id="ST-3401",
            department="CSE",
            semester=3,
        )
        Enrollment.objects.create(student=student, course=course)
        teacher_user = User.objects.create_user(
            username="course-roster-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher_user,
            role="teacher",
            status="approved",
        )
        student_user = User.objects.create_user(
            username="course-roster-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=student_user,
            role="student",
            status="approved",
            student=student,
        )
        endpoints = (
            ("get", f"/admin/courses/{course.id}/students/"),
            ("post", f"/admin/courses/{course.id}/students/"),
            (
                "delete",
                f"/admin/courses/{course.id}/students/{student.student_id}/",
            ),
        )

        for user in (teacher_user, student_user):
            client = Client()
            client.force_login(user)
            for method, path in endpoints:
                with self.subTest(role=user.userprofile.role, method=method):
                    if method == "get":
                        response = client.get(path)
                    elif method == "post":
                        response = client.post(
                            path,
                            data=json.dumps({"student_ids": [student.student_id]}),
                            content_type="application/json",
                        )
                    else:
                        response = client.delete(path)
                    self.assertEqual(response.status_code, 403)

        missing_student = self.client.delete(
            f"/admin/courses/{course.id}/students/ST-MISSING/"
        )
        missing_course = self.client.delete(
            f"/admin/courses/999999/students/{student.student_id}/"
        )
        self.assertEqual(missing_student.status_code, 404)
        self.assertEqual(missing_course.status_code, 404)
        self.assertTrue(
            Enrollment.objects.filter(course=course, student=student).exists()
        )

    def test_course_student_assignment_writes_require_csrf_token(self):
        csrf_client = Client(enforce_csrf_checks=True)
        self.assertTrue(
            csrf_client.login(
                username="course-admin",
                password="test-password",
            )
        )
        csrf_client.get("/admin/courses/")
        csrf_token = csrf_client.cookies["csrftoken"].value
        course = self.create_course()
        student = Student.objects.create(
            name="CSRF Student",
            student_id="ST-3501",
            department="CSE",
            semester=3,
        )
        endpoint = f"/admin/courses/{course.id}/students/"
        payload = json.dumps({"student_ids": [student.student_id]})

        missing_token_response = csrf_client.post(
            endpoint,
            data=payload,
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        valid_token_response = csrf_client.post(
            endpoint,
            data=payload,
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        missing_delete_token = csrf_client.delete(
            f"{endpoint}{student.student_id}/",
            HTTP_ORIGIN="http://localhost:5173",
        )
        valid_delete_token = csrf_client.delete(
            f"{endpoint}{student.student_id}/",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )

        self.assertEqual(missing_token_response.status_code, 403)
        self.assertEqual(valid_token_response.status_code, 200)
        self.assertEqual(missing_delete_token.status_code, 403)
        self.assertEqual(valid_delete_token.status_code, 200)

    def test_course_writes_require_csrf_token(self):
        csrf_client = Client(enforce_csrf_checks=True)
        self.assertTrue(
            csrf_client.login(
                username="course-admin",
                password="test-password",
            )
        )
        csrf_client.get("/admin/courses/")
        csrf_token = csrf_client.cookies["csrftoken"].value
        payload = json.dumps(self.course_payload(course_code="CSE401"))
        course = self.create_course(course_code="CSE402")

        missing_token_response = csrf_client.post(
            "/admin/courses/create/",
            data=payload,
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(missing_token_response.status_code, 403)

        missing_update_token = csrf_client.put(
            f"/admin/courses/{course.id}/update/",
            data=json.dumps({"title": "Changed title"}),
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(missing_update_token.status_code, 403)

        missing_delete_token = csrf_client.delete(
            f"/admin/courses/{course.id}/delete/",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(missing_delete_token.status_code, 403)

        valid_token_response = csrf_client.post(
            "/admin/courses/create/",
            data=payload,
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(valid_token_response.status_code, 201)


class ClassScheduleApiTests(TestCase):
    def setUp(self):
        admin = User.objects.create_user(
            username="schedule-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=admin,
            role="admin",
            status="approved",
        )
        self.admin_user = admin

        self.department = Department.objects.create(
            name="Computer Science",
            code="CSE",
            status="active",
        )
        self.other_department = Department.objects.create(
            name="Electrical Engineering",
            code="EEE",
            status="active",
        )
        self.teacher = self.create_teacher(
            "schedule-teacher",
            "Nadia Rahman",
            "T-SCH-1",
        )
        self.other_teacher = self.create_teacher(
            "schedule-teacher-2",
            "Omar Ali",
            "T-SCH-2",
        )
        self.course = self.create_course(
            "CSE-SCH-1",
            self.teacher,
            self.department,
        )
        self.other_course = self.create_course(
            "EEE-SCH-2",
            self.other_teacher,
            self.other_department,
        )
        self.schedule = ClassSchedule.objects.create(
            course=self.course,
            day="Monday",
            start_time=time(9, 0),
            end_time=time(10, 0),
            room="R101",
        )

        self.student = Student.objects.create(
            name="Schedule Student",
            student_id="ST-SCH-1",
            department="CSE",
            semester=1,
        )
        self.student_user = User.objects.create_user(
            username="schedule-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.student_user,
            role="student",
            status="approved",
            student=self.student,
        )
        self.client.login(
            username="schedule-admin",
            password="test-password",
        )

    def create_teacher(
        self,
        username,
        full_name,
        employee_id,
        status="active",
        user_is_active=True,
        profile_status="approved",
    ):
        user = User.objects.create_user(
            username=username,
            password="test-password",
            is_active=user_is_active,
        )
        UserProfile.objects.create(
            user=user,
            role="teacher",
            status=profile_status,
        )
        return Teacher.objects.create(
            user=user,
            full_name=full_name,
            email=f"{username}@example.com",
            phone="555-0101",
            gender="other",
            employee_id=employee_id,
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
            status=status,
        )

    def create_course(self, course_code, teacher, department):
        return Course.objects.create(
            course_code=course_code,
            title=f"{course_code} Course",
            credits=3,
            semester=1,
            department=department,
            instructor_name=teacher.full_name if teacher else "Unassigned",
            instructor_email=teacher.email if teacher else "",
            assigned_teacher=teacher,
        )

    def schedule_payload(self, course=None, **overrides):
        payload = {
            "course_id": (course or self.course).id,
            "day": "Tuesday",
            "start_time": "10:00",
            "end_time": "11:00",
            "room": "R202",
        }
        payload.update(overrides)
        return payload

    def create_schedule(self, payload=None):
        response = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(payload or self.schedule_payload()),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()["schedule"]

    def test_admin_can_list_filter_create_update_and_delete_schedules(self):
        all_response = self.client.get("/admin/schedules/")
        self.assertEqual(all_response.status_code, 200)
        self.assertEqual(all_response.json()["total_schedules"], 1)
        listed = all_response.json()["schedules"][0]
        self.assertEqual(listed["course_id"], self.course.id)
        self.assertEqual(listed["course_code"], self.course.course_code)
        self.assertEqual(listed["teacher_name"], self.teacher.full_name)
        self.assertEqual(listed["teacher_employee_id"], self.teacher.employee_id)

        created = self.create_schedule(self.schedule_payload(self.other_course))
        for filters in (
            {"course": self.other_course.id},
            {"teacher": self.other_teacher.id},
            {"day": "Tuesday"},
        ):
            with self.subTest(filters=filters):
                response = self.client.get("/admin/schedules/", filters)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["total_schedules"], 1)
                self.assertEqual(response.json()["schedules"][0]["id"], created["id"])

        combined = self.client.get(
            "/admin/schedules/",
            {
                "course": self.other_course.id,
                "teacher": self.other_teacher.id,
                "day": "Tuesday",
            },
        )
        self.assertEqual(combined.status_code, 200)
        self.assertEqual(combined.json()["total_schedules"], 1)

        update = self.client.put(
            f"/admin/schedules/{created['id']}/update/",
            data=json.dumps({"day": "Wednesday", "room": "R203"}),
            content_type="application/json",
        )
        self.assertEqual(update.status_code, 200)
        self.assertEqual(update.json()["schedule"]["day"], "Wednesday")
        self.assertEqual(update.json()["schedule"]["room"], "R203")

        deleted = self.client.delete(
            f"/admin/schedules/{created['id']}/delete/",
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(
            ClassSchedule.objects.filter(pk=created["id"]).exists()
        )

    def test_anonymous_teacher_and_student_cannot_use_admin_schedule_apis(self):
        paths = (
            ("get", "/admin/schedules/"),
            ("post", "/admin/schedules/create/"),
            ("put", f"/admin/schedules/{self.schedule.id}/update/"),
            ("delete", f"/admin/schedules/{self.schedule.id}/delete/"),
        )

        for method, path in paths:
            with self.subTest(role="anonymous", method=method, path=path):
                client = Client()
                if method == "get":
                    response = client.get(path)
                elif method == "post":
                    response = client.post(
                        path,
                        data=json.dumps(self.schedule_payload()),
                        content_type="application/json",
                    )
                elif method == "put":
                    response = client.put(
                        path,
                        data=json.dumps(self.schedule_payload()),
                        content_type="application/json",
                    )
                else:
                    response = client.delete(path)
                self.assertEqual(response.status_code, 401)

        for role, user in (
            ("teacher", self.teacher.user),
            ("student", self.student_user),
        ):
            client = Client()
            client.force_login(user)
            for method, path in paths:
                with self.subTest(role=role, method=method, path=path):
                    if method == "get":
                        response = client.get(path)
                    elif method == "post":
                        response = client.post(
                            path,
                            data=json.dumps(self.schedule_payload()),
                            content_type="application/json",
                        )
                    elif method == "put":
                        response = client.put(
                            path,
                            data=json.dumps(self.schedule_payload()),
                            content_type="application/json",
                        )
                    else:
                        response = client.delete(path)
                    self.assertEqual(response.status_code, 403)

    def test_superuser_can_access_admin_schedule_list(self):
        superuser = User.objects.create_superuser(
            username="schedule-root",
            email="root@example.com",
            password="test-password",
        )
        client = Client()
        client.force_login(superuser)

        response = client.get("/admin/schedules/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total_schedules"], 1)

    def test_rejects_invalid_weekday_and_time_range(self):
        invalid_day = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(self.schedule_payload(day="Funday")),
            content_type="application/json",
        )
        self.assertEqual(invalid_day.status_code, 400)
        self.assertEqual(invalid_day.json()["field"], "day")

        invalid_time = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(self.schedule_payload(
                start_time="11:00",
                end_time="10:00",
            )),
            content_type="application/json",
        )
        self.assertEqual(invalid_time.status_code, 400)
        self.assertEqual(invalid_time.json()["field"], "end_time")

    def test_rejects_unassigned_and_inactive_teacher_courses(self):
        unassigned_course = self.create_course(
            "CSE-SCH-UNASSIGNED",
            None,
            self.department,
        )
        inactive_teacher = self.create_teacher(
            "schedule-inactive-teacher",
            "Inactive Teacher",
            "T-SCH-INACTIVE",
            status="inactive",
        )
        inactive_course = self.create_course(
            "CSE-SCH-INACTIVE",
            inactive_teacher,
            self.department,
        )

        for course in (unassigned_course, inactive_course):
            with self.subTest(course=course.course_code):
                response = self.client.post(
                    "/admin/schedules/create/",
                    data=json.dumps(self.schedule_payload(course)),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], "course_id")

    def test_rejects_overlapping_teacher_schedule(self):
        same_teacher_course = self.create_course(
            "CSE-SCH-SAME-TEACHER",
            self.teacher,
            self.department,
        )

        response = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(self.schedule_payload(
                same_teacher_course,
                day="Monday",
                start_time="09:30",
                end_time="10:30",
                room="R102",
            )),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["conflict"], "teacher")
        self.assertEqual(
            response.json()["conflicting_schedule_id"],
            self.schedule.id,
        )

    def test_rejects_overlapping_room_schedule(self):
        response = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(self.schedule_payload(
                self.other_course,
                day="Monday",
                start_time="09:30",
                end_time="10:30",
                room="r101",
            )),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["conflict"], "room")

    def test_rejects_overlapping_course_schedule(self):
        response = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(self.schedule_payload(
                day="Monday",
                start_time="09:30",
                end_time="10:30",
                room="R102",
            )),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["conflict"], "course")

    def test_adjacent_slots_are_allowed_and_update_excludes_current_schedule(self):
        adjacent = self.client.post(
            "/admin/schedules/create/",
            data=json.dumps(self.schedule_payload(
                day="Monday",
                start_time="10:00",
                end_time="11:00",
                room="R101",
            )),
            content_type="application/json",
        )
        self.assertEqual(adjacent.status_code, 201, adjacent.content)

        update = self.client.put(
            f"/admin/schedules/{self.schedule.id}/update/",
            data=json.dumps({
                "course_id": self.course.id,
                "day": "Monday",
                "start_time": "09:00",
                "end_time": "10:00",
                "room": "R101",
            }),
            content_type="application/json",
        )
        self.assertEqual(update.status_code, 200, update.content)

    def test_teacher_and_student_routine_apis_remain_course_restricted(self):
        other_schedule = ClassSchedule.objects.create(
            course=self.other_course,
            day="Tuesday",
            start_time=time(10, 0),
            end_time=time(11, 0),
            room="R202",
        )

        teacher_client = Client()
        teacher_client.force_login(self.teacher.user)
        teacher_response = teacher_client.get("/teacher/schedule/")
        self.assertEqual(teacher_response.status_code, 200)
        self.assertEqual(
            [row["id"] for row in teacher_response.json()["schedule"]],
            [self.schedule.id],
        )

        Enrollment.objects.create(student=self.student, course=self.course)
        student_client = Client()
        student_client.force_login(self.student_user)
        student_response = student_client.get(
            f"/student/{self.student.student_id}/courses/"
        )
        self.assertEqual(student_response.status_code, 200)
        student_courses = student_response.json()
        self.assertEqual(
            [row["course_code"] for row in student_courses],
            [self.course.course_code],
        )
        self.assertEqual(
            len(student_courses[0]["schedules"]),
            1,
        )
        self.assertNotEqual(
            student_courses[0]["schedules"][0]["room"],
            other_schedule.room,
        )

    def test_schedule_write_apis_require_csrf_tokens(self):
        csrf_client = Client(enforce_csrf_checks=True)
        self.assertTrue(
            csrf_client.login(
                username="schedule-admin",
                password="test-password",
            )
        )
        csrf_client.get("/admin/schedules/")
        csrf_token = csrf_client.cookies["csrftoken"].value
        payload = json.dumps(self.schedule_payload(
            self.other_course,
            day="Tuesday",
        ))

        missing_create = csrf_client.post(
            "/admin/schedules/create/",
            data=payload,
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        missing_update = csrf_client.put(
            f"/admin/schedules/{self.schedule.id}/update/",
            data=json.dumps({"room": "R303"}),
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        missing_delete = csrf_client.delete(
            f"/admin/schedules/{self.schedule.id}/delete/",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(missing_create.status_code, 403)
        self.assertEqual(missing_update.status_code, 403)
        self.assertEqual(missing_delete.status_code, 403)

        valid_create = csrf_client.post(
            "/admin/schedules/create/",
            data=payload,
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(valid_create.status_code, 201)
        schedule_id = valid_create.json()["schedule"]["id"]

        valid_update = csrf_client.put(
            f"/admin/schedules/{schedule_id}/update/",
            data=json.dumps({"room": "R204"}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(valid_update.status_code, 200)

        valid_delete = csrf_client.delete(
            f"/admin/schedules/{schedule_id}/delete/",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(valid_delete.status_code, 200)


class NoticeApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="notice-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.admin,
            role="admin",
            status="approved",
        )
        self.client.login(username="notice-admin", password="test-password")
        self.notice = Notice.objects.create(
            title="Existing Notice",
            message="An existing notice message",
            created_by=self.admin,
        )

    def notice_payload(self, **overrides):
        payload = {
            "title": "New Notice",
            "message": "A message for the new notice",
        }
        payload.update(overrides)
        return payload

    def test_notice_endpoints_require_admin_role(self):
        endpoints = (
            ("get", "/admin/notices/"),
            ("get", "/admin/notices/search/"),
            ("get", f"/admin/notices/{self.notice.id}/"),
            ("post", "/admin/notices/create/"),
            ("put", f"/admin/notices/{self.notice.id}/update/"),
            ("delete", f"/admin/notices/{self.notice.id}/delete/"),
        )

        self.client.logout()
        for method, path in endpoints:
            with self.subTest(role="anonymous", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data=json.dumps(self.notice_payload()),
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 401)

        teacher = User.objects.create_user(
            username="notice-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher,
            role="teacher",
            status="approved",
        )
        self.client.login(username="notice-teacher", password="test-password")
        for method, path in endpoints:
            with self.subTest(role="teacher", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data=json.dumps(self.notice_payload()),
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 403)

    def test_list_details_create_update_and_search_responses_are_consistent(self):
        expected_fields = {
            "id",
            "title",
            "message",
            "created_by",
            "created_at",
            "updated_at",
        }

        list_response = self.client.get("/admin/notices/")
        detail_response = self.client.get(
            f"/admin/notices/{self.notice.id}/"
        )
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(detail_response.status_code, 200)
        listed_notice = list_response.json()["notices"][0]
        detailed_notice = detail_response.json()["notice"]
        self.assertEqual(set(listed_notice), expected_fields)
        self.assertEqual(detailed_notice, listed_notice)

        create_response = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload()),
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 201)
        created_notice = create_response.json()["notice"]
        self.assertEqual(set(created_notice), expected_fields)
        self.assertEqual(created_notice["created_by"], self.admin.username)

        update_response = self.client.put(
            f"/admin/notices/{created_notice['id']}/update/",
            data=json.dumps({"title": "Updated Notice"}),
            content_type="application/json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(set(update_response.json()["notice"]), expected_fields)

        search_response = self.client.get(
            "/admin/notices/search/",
            {"search": "Updated Notice"},
        )
        self.assertEqual(search_response.status_code, 200)
        self.assertEqual(search_response.json()["total_notices"], 1)
        self.assertEqual(
            set(search_response.json()["notices"][0]),
            expected_fields,
        )

    def test_create_and_update_notice(self):
        create_response = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload(title="  New Notice  ")),
            content_type="application/json",
        )

        self.assertEqual(create_response.status_code, 201)
        created_notice = Notice.objects.get(title="New Notice")
        self.assertEqual(created_notice.created_by, self.admin)

        update_response = self.client.put(
            f"/admin/notices/{created_notice.id}/update/",
            data=json.dumps({
                "title": "Updated title",
                "message": "Updated message",
            }),
            content_type="application/json",
        )

        self.assertEqual(update_response.status_code, 200)
        created_notice.refresh_from_db()
        self.assertEqual(created_notice.title, "Updated title")
        self.assertEqual(created_notice.message, "Updated message")

    def test_search_matches_title_and_message_and_empty_search_lists_all(self):
        Notice.objects.create(
            title="Different title",
            message="Searchable phrase in the message",
            created_by=self.admin,
        )

        title_response = self.client.get(
            "/admin/notices/search/",
            {"search": "existing notice"},
        )
        message_response = self.client.get(
            "/admin/notices/search/",
            {"search": "searchable phrase"},
        )
        empty_search_response = self.client.get(
            "/admin/notices/search/",
            {"search": "   "},
        )

        self.assertEqual(title_response.status_code, 200)
        self.assertEqual(title_response.json()["total_notices"], 1)
        self.assertEqual(message_response.status_code, 200)
        self.assertEqual(message_response.json()["total_notices"], 1)
        self.assertEqual(empty_search_response.status_code, 200)
        self.assertEqual(empty_search_response.json()["total_notices"], 2)

    def test_create_rejects_malformed_non_object_and_missing_required_fields(self):
        for body in ("{", "[]", "null", "1", '"notice"'):
            with self.subTest(body=body):
                response = self.client.post(
                    "/admin/notices/create/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json())

        for field in ("title", "message"):
            for value in (None, ""):
                with self.subTest(field=field, value=value):
                    payload = self.notice_payload()
                    if value is None:
                        payload.pop(field)
                    else:
                        payload[field] = value
                    response = self.client.post(
                        "/admin/notices/create/",
                        data=json.dumps(payload),
                        content_type="application/json",
                    )
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json()["field"], field)

    def test_create_rejects_wrong_types_overlong_title_and_unsupported_fields(self):
        for field in ("title", "message"):
            for value in (1, True, [], {}, None):
                with self.subTest(field=field, value=value):
                    response = self.client.post(
                        "/admin/notices/create/",
                        data=json.dumps(self.notice_payload(**{field: value})),
                        content_type="application/json",
                    )
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json()["field"], field)

        overlong_title = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload(title="T" * 201)),
            content_type="application/json",
        )
        self.assertEqual(overlong_title.status_code, 400)
        self.assertEqual(overlong_title.json()["field"], "title")

        unsupported = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload(category="Academic")),
            content_type="application/json",
        )
        self.assertEqual(unsupported.status_code, 400)
        self.assertEqual(unsupported.json()["field"], "category")

    def test_update_rejects_invalid_json_types_empty_and_unsupported_fields(self):
        for body in ("{", "[]", "null", "1", '"notice"'):
            with self.subTest(body=body):
                response = self.client.put(
                    f"/admin/notices/{self.notice.id}/update/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

        for payload in ({}, {"title": ""}, {"message": "  "}):
            with self.subTest(payload=payload):
                response = self.client.put(
                    f"/admin/notices/{self.notice.id}/update/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

        for field, value in (
            ("title", []),
            ("title", "T" * 201),
            ("message", False),
            ("category", "Academic"),
        ):
            with self.subTest(field=field, value=value):
                response = self.client.put(
                    f"/admin/notices/{self.notice.id}/update/",
                    data=json.dumps({field: value}),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], field)

    def test_delete_notice(self):
        response = self.client.delete(
            f"/admin/notices/{self.notice.id}/delete/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["success"], True)
        self.assertFalse(Notice.objects.filter(id=self.notice.id).exists())

    def test_notice_writes_require_csrf_token(self):
        csrf_client = Client(enforce_csrf_checks=True)
        self.assertTrue(
            csrf_client.login(
                username="notice-admin",
                password="test-password",
            )
        )
        csrf_client.get("/admin/notices/")
        csrf_token = csrf_client.cookies["csrftoken"].value

        create_without_token = csrf_client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload()),
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        update_without_token = csrf_client.put(
            f"/admin/notices/{self.notice.id}/update/",
            data=json.dumps({"title": "Updated"}),
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        delete_without_token = csrf_client.delete(
            f"/admin/notices/{self.notice.id}/delete/",
            HTTP_ORIGIN="http://localhost:5173",
        )

        self.assertEqual(create_without_token.status_code, 403)
        self.assertEqual(update_without_token.status_code, 403)
        self.assertEqual(delete_without_token.status_code, 403)

        create_with_token = csrf_client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload()),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(create_with_token.status_code, 201)


class StudentAssignmentApiTests(TestCase):
    def setUp(self):
        self.media_directory = tempfile.TemporaryDirectory()
        media_settings = override_settings(MEDIA_ROOT=self.media_directory.name)
        media_settings.enable()
        self.addCleanup(self.media_directory.cleanup)
        self.addCleanup(media_settings.disable)

        department = Department.objects.create(name="Assignments", code="ASM")
        teacher_user = User.objects.create_user(
            username="student-assignment-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher_user,
            role="teacher",
            status="approved",
        )
        self.teacher = Teacher.objects.create(
            user=teacher_user,
            full_name="Assignment Teacher",
            email="student-assignment-teacher@example.com",
            phone="555-0501",
            gender="other",
            department="ASM",
            designation="Lecturer",
            qualification="MSc",
        )
        course = Course.objects.create(
            course_code="ASM101",
            title="Assignment Course",
            credits=3,
            semester=1,
            department=department,
            instructor_name=self.teacher.full_name,
            assigned_teacher=self.teacher,
        )
        self.student = Student.objects.create(
            name="Enrolled Student",
            student_id="ASM-001",
            department="ASM",
        )
        self.student_user = User.objects.create_user(
            username="enrolled-assignment-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.student_user,
            role="student",
            status="approved",
            student=self.student,
        )
        Enrollment.objects.create(student=self.student, course=course)

        self.other_student = Student.objects.create(
            name="Other Enrolled Student",
            student_id="ASM-002",
            department="ASM",
        )
        self.other_student_user = User.objects.create_user(
            username="other-assignment-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.other_student_user,
            role="student",
            status="approved",
            student=self.other_student,
        )
        Enrollment.objects.create(student=self.other_student, course=course)

        self.unenrolled_student = Student.objects.create(
            name="Unenrolled Student",
            student_id="ASM-003",
            department="ASM",
        )
        self.unenrolled_user = User.objects.create_user(
            username="unenrolled-assignment-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.unenrolled_user,
            role="student",
            status="approved",
            student=self.unenrolled_student,
        )

        self.assignment = Assignment.objects.create(
            course=course,
            created_by=self.teacher,
            title="Assignment One",
            description="Answer the questions.",
            due_date=timezone.now() + timedelta(days=2),
            total_marks=Decimal("20.00"),
        )
        self.unsubmitted_assignment = Assignment.objects.create(
            course=course,
            created_by=self.teacher,
            title="Assignment Two",
            due_date=timezone.now() + timedelta(days=3),
            total_marks=Decimal("10.00"),
        )
        self.client.force_login(self.student_user)

    def test_assignment_list_is_enrollment_scoped_and_shows_only_own_grade(self):
        AssignmentSubmission.objects.create(
            assignment=self.assignment,
            student=self.student,
            submission_text="My private answer",
            marks=Decimal("18.00"),
            feedback="Good work.",
            graded_by=self.teacher,
            graded_at=timezone.now(),
        )
        AssignmentSubmission.objects.create(
            assignment=self.assignment,
            student=self.other_student,
            submission_text="Another student's private answer",
            marks=Decimal("2.00"),
            feedback="Private feedback.",
            graded_by=self.teacher,
            graded_at=timezone.now(),
        )

        response = self.client.get("/student/assignments/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_assignments"], 2)
        by_id = {item["id"]: item for item in body["assignments"]}
        own_assignment = by_id[self.assignment.id]
        self.assertEqual(own_assignment["submission_status"], "graded")
        self.assertEqual(own_assignment["submission_text"], "My private answer")
        self.assertEqual(own_assignment["marks"], "18.00")
        self.assertEqual(own_assignment["feedback"], "Good work.")
        self.assertNotIn("Another student's private answer", response.content.decode())
        self.assertNotIn("Private feedback.", response.content.decode())
        self.assertEqual(
            by_id[self.unsubmitted_assignment.id]["submission_status"],
            "not_submitted",
        )
        self.assertNotIn("marks", by_id[self.unsubmitted_assignment.id])
        self.assertNotIn("feedback", by_id[self.unsubmitted_assignment.id])

    def test_unauthenticated_student_assignment_requests_are_rejected(self):
        self.client.logout()

        listing = self.client.get("/student/assignments/")
        submission = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({"submission_text": "Answer"}),
            content_type="application/json",
        )

        self.assertEqual(listing.status_code, 401)
        self.assertEqual(submission.status_code, 401)

    def test_student_can_submit_and_resubmit_only_their_own_text(self):
        spoofed = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({
                "submission_text": "Attempted spoof",
                "student_id": self.other_student.student_id,
            }),
            content_type="application/json",
        )
        self.assertEqual(spoofed.status_code, 400)
        self.assertFalse(AssignmentSubmission.objects.exists())

        empty = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({"submission_text": "   "}),
            content_type="application/json",
        )
        self.assertEqual(empty.status_code, 400)

        first = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({"submission_text": "First answer"}),
            content_type="application/json",
        )
        self.assertEqual(first.status_code, 201)
        submission = AssignmentSubmission.objects.get(
            assignment=self.assignment,
            student=self.student,
        )
        original_id = submission.id
        self.assertEqual(first.json()["submission"]["submission_status"], "submitted")

        submission.marks = Decimal("10.00")
        submission.feedback = "Old feedback"
        submission.graded_by = self.teacher
        submission.graded_at = timezone.now()
        submission.save()

        second = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({"submission_text": "Revised answer"}),
            content_type="application/json",
        )
        self.assertEqual(second.status_code, 200)
        submission.refresh_from_db()
        self.assertEqual(submission.id, original_id)
        self.assertEqual(submission.submission_text, "Revised answer")
        self.assertIsNone(submission.marks)
        self.assertEqual(submission.feedback, "")
        self.assertIsNone(submission.graded_by)
        self.assertIsNone(submission.graded_at)
        self.assertEqual(AssignmentSubmission.objects.count(), 1)

    def test_non_enrolled_student_cannot_list_or_submit_assignment(self):
        self.client.force_login(self.unenrolled_user)

        listing = self.client.get("/student/assignments/")
        submission = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({"submission_text": "Unauthorized answer"}),
            content_type="application/json",
        )

        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.json()["total_assignments"], 0)
        self.assertEqual(submission.status_code, 404)
        self.assertFalse(AssignmentSubmission.objects.exists())

    def test_student_cannot_submit_after_deadline(self):
        self.assignment.due_date = timezone.now() - timedelta(seconds=1)
        self.assignment.save(update_fields=["due_date"])

        response = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data=json.dumps({"submission_text": "Late answer"}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertFalse(AssignmentSubmission.objects.exists())

    def test_student_cannot_access_teacher_submission_or_grading_endpoints(self):
        submission = AssignmentSubmission.objects.create(
            assignment=self.assignment,
            student=self.student,
            submission_text="My answer",
        )

        submissions = self.client.get(
            f"/teacher/assignments/{self.assignment.id}/submissions/"
        )
        grade = self.client.put(
            f"/teacher/assignment-submissions/{submission.id}/grade/",
            data=json.dumps({"marks": "10.00"}),
            content_type="application/json",
        )

        self.assertEqual(submissions.status_code, 403)
        self.assertEqual(grade.status_code, 403)
        submission.refresh_from_db()
        self.assertIsNone(submission.marks)

    def test_file_upload_accepts_allowed_extensions_and_rejects_invalid_files(self):
        for extension in ("pdf", "docx", "doc", "jpg", "jpeg", "png"):
            with self.subTest(extension=extension):
                response = self.client.post(
                    f"/student/assignments/{self.assignment.id}/submit/",
                    data={
                        "file": SimpleUploadedFile(
                            f"answer.{extension}", b"file contents"
                        ),
                    },
                )
                self.assertIn(response.status_code, (200, 201))
                self.assertTrue(response.json()["submission"]["has_file"])

        blocked = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data={"file": SimpleUploadedFile("answer.exe", b"not allowed")},
        )
        oversized = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data={
                "file": SimpleUploadedFile(
                    "large.pdf", b"x" * (5 * 1024 * 1024 + 1)
                ),
            },
        )
        empty = self.client.post(
            f"/student/assignments/{self.assignment.id}/submit/",
            data={},
        )

        self.assertEqual(blocked.status_code, 400)
        self.assertEqual(oversized.status_code, 400)
        self.assertEqual(empty.status_code, 400)

    def test_student_download_is_private_and_requires_current_enrollment(self):
        submission = AssignmentSubmission.objects.create(
            assignment=self.assignment,
            student=self.student,
            file=SimpleUploadedFile("private.pdf", b"private assignment file"),
        )
        own_download = self.client.get(
            f"/student/assignment-submissions/{submission.id}/download/"
        )
        self.assertEqual(own_download.status_code, 200)
        self.assertIn("attachment", own_download["Content-Disposition"])
        self.assertEqual(b"".join(own_download.streaming_content), b"private assignment file")

        self.client.force_login(self.other_student_user)
        other_student_download = self.client.get(
            f"/student/assignment-submissions/{submission.id}/download/"
        )
        self.assertEqual(other_student_download.status_code, 404)

        self.client.force_login(self.unenrolled_user)
        unenrolled_download = self.client.get(
            f"/student/assignment-submissions/{submission.id}/download/"
        )
        self.assertEqual(unenrolled_download.status_code, 404)

    def test_teacher_download_requires_current_course_assignment(self):
        submission = AssignmentSubmission.objects.create(
            assignment=self.assignment,
            student=self.student,
            file=SimpleUploadedFile("teacher.pdf", b"teacher access"),
        )
        self.client.force_login(self.teacher.user)
        allowed = self.client.get(
            f"/teacher/assignment-submissions/{submission.id}/download/"
        )
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(b"".join(allowed.streaming_content), b"teacher access")

        other_teacher_user = User.objects.create_user(
            username="upload-other-teacher", password="test-password"
        )
        UserProfile.objects.create(
            user=other_teacher_user, role="teacher", status="approved"
        )
        other_teacher = Teacher.objects.create(
            user=other_teacher_user,
            full_name="Other Upload Teacher",
            email="upload-other-teacher@example.com",
            phone="555-0502",
            gender="other",
            department="ASM",
            designation="Lecturer",
            qualification="MSc",
        )
        self.client.force_login(other_teacher_user)
        denied = self.client.get(
            f"/teacher/assignment-submissions/{submission.id}/download/"
        )
        self.assertEqual(denied.status_code, 403)

    def test_download_rejects_path_traversal_in_stored_file_name(self):
        submission = AssignmentSubmission.objects.create(
            assignment=self.assignment,
            student=self.student,
            submission_text="A response",
        )
        submission.file.name = "../settings.py"
        submission.save(update_fields=["file"])

        response = self.client.get(
            f"/student/assignment-submissions/{submission.id}/download/"
        )

        self.assertEqual(response.status_code, 404)


class ExamModelTests(TestCase):
    def setUp(self):
        department = Department.objects.create(
            name="Exam Department",
            code="EXM",
        )
        self.course = Course.objects.create(
            course_code="EXM101",
            title="Exam Course",
            credits=3,
            semester=1,
            department=department,
            instructor_name="Exam Instructor",
        )

    def test_valid_exam_creation(self):
        exam = Exam(
            course=self.course,
            title="Midterm",
            exam_date=date(2026, 12, 15),
            start_time=time(9, 0),
            end_time=time(11, 0),
            room="Room 101",
        )
        exam.full_clean()
        exam.save()

        self.assertEqual(self.course.exams.get(), exam)
        self.assertIsNotNone(exam.created_at)
        self.assertIsNotNone(exam.updated_at)

    def test_invalid_time_range_fails_model_validation(self):
        exam = Exam(
            course=self.course,
            title="Invalid Exam",
            exam_date=date(2026, 12, 15),
            start_time=time(11, 0),
            end_time=time(9, 0),
            room="Room 101",
        )

        with self.assertRaises(ValidationError) as error:
            exam.full_clean()

        self.assertIn("end_time", error.exception.message_dict)

    def test_status_defaults_to_draft(self):
        exam = Exam.objects.create(
            course=self.course,
            title="Final",
            exam_date=date(2026, 12, 20),
            start_time=time(9, 0),
            end_time=time(12, 0),
            room="Room 102",
        )

        self.assertEqual(exam.status, "draft")


class AdminExamApiTests(TestCase):
    def setUp(self):
        self.admin = self.make_user("exam-admin", "admin")
        self.teacher_user = self.make_user("exam-teacher", "teacher")
        self.student_user = self.make_user("exam-student", "student")
        self.client.force_login(self.admin)
        self.department = Department.objects.create(name="Exam API Dept", code="EAPI")
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Exam API Teacher",
            email="exam-api-teacher@example.com",
            phone="555-1000",
            gender="other",
            department="EAPI",
            designation="Lecturer",
            qualification="MSc",
        )
        self.other_teacher_user = self.make_user("exam-teacher-other", "teacher")
        self.other_teacher = Teacher.objects.create(
            user=self.other_teacher_user,
            full_name="Other Exam Teacher",
            email="exam-api-other@example.com",
            phone="555-1001",
            gender="other",
            department="EAPI",
            designation="Lecturer",
            qualification="MSc",
        )
        self.course = self.make_course("EAPI101", self.teacher)
        self.same_teacher_course = self.make_course("EAPI102", self.teacher)
        self.other_course = self.make_course("EAPI201", self.other_teacher)

    def make_user(self, username, role):
        user = User.objects.create_user(username=username, password="test-password")
        UserProfile.objects.create(user=user, role=role, status="approved")
        return user

    def make_course(self, course_code, teacher):
        return Course.objects.create(
            course_code=course_code,
            title=f"{course_code} Course",
            credits=3,
            semester=1,
            department=self.department,
            instructor_name=teacher.full_name,
            assigned_teacher=teacher,
        )

    def payload(self, course=None, **overrides):
        data = {
            "course_id": (course or self.course).id,
            "title": "Midterm",
            "exam_date": "2026-12-20",
            "start_time": "09:00",
            "end_time": "10:00",
            "room": "E101",
        }
        data.update(overrides)
        return data

    def create_exam(self, course=None, **overrides):
        response = self.client.post(
            "/admin/exams/create/",
            data=json.dumps(self.payload(course, **overrides)),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()["exam"]

    def test_admin_only_permission_and_anonymous_access(self):
        self.client.logout()
        self.assertEqual(self.client.get("/admin/exams/").status_code, 401)
        self.client.force_login(self.teacher_user)
        self.assertEqual(self.client.get("/admin/exams/").status_code, 403)
        self.client.force_login(self.student_user)
        self.assertEqual(self.client.get("/admin/exams/").status_code, 403)

    def test_admin_can_create_list_update_publish_and_cancel(self):
        created = self.create_exam()
        self.assertEqual(created["course_code"], self.course.course_code)
        self.assertEqual(created["teacher_name"], self.teacher.full_name)
        self.assertNotIn("email", created)

        listed = self.client.get("/admin/exams/").json()
        self.assertEqual(listed["total_exams"], 1)
        self.assertEqual(listed["exams"][0]["id"], created["id"])

        updated_payload = {"title": "Updated Midterm", "room": "E102"}
        updated = self.client.put(
            f"/admin/exams/{created['id']}/update/",
            data=json.dumps(updated_payload),
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(updated.json()["exam"]["title"], "Updated Midterm")
        self.assertEqual(updated.json()["exam"]["room"], "E102")

        published = self.client.post(f"/admin/exams/{created['id']}/publish/")
        self.assertEqual(published.status_code, 200)
        self.assertEqual(published.json()["exam"]["status"], "published")
        cancelled = self.client.post(f"/admin/exams/{created['id']}/cancel/")
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.json()["exam"]["status"], "cancelled")

    def test_missing_invalid_course_and_invalid_time_are_rejected(self):
        missing_course = self.payload()
        del missing_course["course_id"]
        response = self.client.post(
            "/admin/exams/create/", data=json.dumps(missing_course),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field"], "course_id")

        invalid_course = self.client.post(
            "/admin/exams/create/",
            data=json.dumps(self.payload(course_id=999999)),
            content_type="application/json",
        )
        self.assertEqual(invalid_course.status_code, 404)

        invalid_time = self.client.post(
            "/admin/exams/create/",
            data=json.dumps(self.payload(start_time="10:00", end_time="10:00")),
            content_type="application/json",
        )
        self.assertEqual(invalid_time.status_code, 400)
        self.assertEqual(invalid_time.json()["field"], "end_time")

    def test_same_room_overlap_is_rejected_and_back_to_back_is_allowed(self):
        self.create_exam()
        same_room = self.client.post(
            "/admin/exams/create/",
            data=json.dumps(self.payload(self.other_course, start_time="09:30", end_time="10:30")),
            content_type="application/json",
        )
        self.assertEqual(same_room.status_code, 409)
        self.assertEqual(same_room.json()["conflict"], "room")

        back_to_back = self.client.post(
            "/admin/exams/create/",
            data=json.dumps(self.payload(self.other_course, start_time="10:00", end_time="11:00")),
            content_type="application/json",
        )
        self.assertEqual(back_to_back.status_code, 201, back_to_back.content)

    def test_same_teacher_overlap_is_rejected(self):
        self.create_exam()
        response = self.client.post(
            "/admin/exams/create/",
            data=json.dumps(self.payload(self.same_teacher_course, room="E202", start_time="09:30", end_time="10:30")),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["conflict"], "teacher")

    def test_update_excludes_current_exam_from_conflict_check(self):
        exam = self.create_exam()
        response = self.client.put(
            f"/admin/exams/{exam['id']}/update/",
            data=json.dumps({"title": "Retitled"}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)

    def test_cancelled_exam_cannot_be_published(self):
        exam = self.create_exam()
        self.client.post(f"/admin/exams/{exam['id']}/cancel/")
        response = self.client.post(f"/admin/exams/{exam['id']}/publish/")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            Exam.objects.get(pk=exam["id"]).status,
            "cancelled",
        )


class ExamReadApiTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="Read Exam Dept", code="REX")
        self.teacher_user = self.make_user("read-exam-teacher", "teacher")
        self.teacher = self.make_teacher(self.teacher_user, "Read Exam Teacher", "T-REX-1")
        self.other_teacher_user = self.make_user("read-exam-other-teacher", "teacher")
        self.other_teacher = self.make_teacher(
            self.other_teacher_user, "Other Read Teacher", "T-REX-2"
        )
        self.student_user = self.make_user("read-exam-student", "student")
        self.student = self.make_student(self.student_user, "REX-S-1")
        self.other_student_user = self.make_user("read-exam-other-student", "student")
        self.other_student = self.make_student(self.other_student_user, "REX-S-2")
        self.course = self.make_course("REX101", self.teacher)
        self.other_course = self.make_course("REX201", self.other_teacher)
        Enrollment.objects.create(student=self.student, course=self.course)
        Enrollment.objects.create(student=self.other_student, course=self.other_course)
        self.teacher_client = Client()
        self.teacher_client.force_login(self.teacher_user)
        self.student_client = Client()
        self.student_client.force_login(self.student_user)

    def make_user(self, username, role, status="approved"):
        user = User.objects.create_user(username=username, password="test-password")
        UserProfile.objects.create(user=user, role=role, status=status)
        return user

    def make_teacher(self, user, name, employee_id):
        return Teacher.objects.create(
            user=user,
            full_name=name,
            email=f"{user.username}@example.com",
            phone="555-1100",
            gender="other",
            employee_id=employee_id,
            department="REX",
            designation="Lecturer",
            qualification="MSc",
        )

    def make_student(self, user, student_id, profile_status="approved"):
        student = Student.objects.create(
            name=f"Student {student_id}", student_id=student_id, department="REX"
        )
        user.userprofile.student = student
        user.userprofile.status = profile_status
        user.userprofile.save(update_fields=("student", "status"))
        return student

    def make_course(self, code, teacher):
        return Course.objects.create(
            course_code=code,
            title=f"{code} Course",
            credits=3,
            semester=1,
            department=self.department,
            instructor_name=teacher.full_name,
            assigned_teacher=teacher,
        )

    def make_exam(self, course, status="draft", title="Midterm"):
        return Exam.objects.create(
            course=course,
            title=title,
            exam_date=date(2026, 12, 20),
            start_time=time(9, 0),
            end_time=time(10, 0),
            room="R-EXAM-1",
            status=status,
        )

    def test_approved_teacher_sees_all_statuses_for_assigned_courses_only(self):
        own = [
            self.make_exam(self.course, "draft", "Draft Exam"),
            self.make_exam(self.course, "published", "Published Exam"),
            self.make_exam(self.course, "cancelled", "Cancelled Exam"),
        ]
        self.make_exam(self.other_course, "published", "Other Course Exam")

        response = self.teacher_client.get("/teacher/exams/?teacher_id=999999")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_exams"], 3)
        self.assertEqual({exam["id"] for exam in body["exams"]}, {exam.id for exam in own})
        self.assertEqual(
            {exam["status"] for exam in body["exams"]},
            {"draft", "published", "cancelled"},
        )
        self.assertEqual(body["exams"][0]["course_name"], self.course.title)

    def test_teacher_cannot_see_another_teachers_course_exams(self):
        other_exam = self.make_exam(self.other_course, "published")
        self.make_exam(self.course, "draft")

        response = self.teacher_client.get("/teacher/exams/")

        self.assertEqual(response.status_code, 200)
        self.assertNotIn(other_exam.id, {exam["id"] for exam in response.json()["exams"]})

    def test_unapproved_teacher_is_denied(self):
        pending_user = self.make_user("read-exam-pending-teacher", "teacher", "pending")
        self.make_teacher(pending_user, "Pending Teacher", "T-REX-3")
        client = Client()
        client.force_login(pending_user)

        self.assertEqual(client.get("/teacher/exams/").status_code, 403)

    def test_approved_student_sees_published_exams_only_for_enrolled_courses(self):
        published = self.make_exam(self.course, "published", "Published Exam")
        self.make_exam(self.course, "draft", "Draft Exam")
        self.make_exam(self.course, "cancelled", "Cancelled Exam")
        self.make_exam(self.other_course, "published", "Unenrolled Course Exam")

        response = self.student_client.get("/student/exams/?student_id=REX-S-2")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_exams"], 1)
        self.assertEqual(body["exams"][0]["id"], published.id)
        self.assertNotIn("status", body["exams"][0])
        self.assertEqual(body["exams"][0]["course_name"], self.course.title)

    def test_student_cannot_see_another_students_course_exams_unless_enrolled(self):
        other_exam = self.make_exam(self.other_course, "published")

        response = self.student_client.get("/student/exams/")

        self.assertEqual(response.status_code, 200)
        self.assertNotIn(other_exam.id, {exam["id"] for exam in response.json()["exams"]})

    def test_unapproved_student_is_denied(self):
        pending_user = self.make_user("read-exam-pending-student", "student", "pending")
        self.make_student(pending_user, "REX-S-P", profile_status="pending")
        client = Client()
        client.force_login(pending_user)

        self.assertEqual(client.get("/student/exams/").status_code, 403)

    def test_anonymous_users_are_denied(self):
        client = Client()
        self.assertEqual(client.get("/teacher/exams/").status_code, 401)
        self.assertEqual(client.get("/student/exams/").status_code, 401)

    def test_both_exam_endpoints_are_get_only(self):
        self.assertEqual(self.teacher_client.post("/teacher/exams/").status_code, 405)
        self.assertEqual(self.student_client.post("/student/exams/").status_code, 405)


class AssignmentModelTests(TestCase):
    def setUp(self):
        department = Department.objects.create(
            name="Assignment Department",
            code="ASG",
        )
        teacher_user = User.objects.create_user(
            username="assignment-teacher",
            password="test-password",
        )
        self.teacher = Teacher.objects.create(
            user=teacher_user,
            full_name="Assignment Teacher",
            email="assignment-teacher@example.com",
            phone="555-0401",
            gender="other",
            department="ASG",
            designation="Lecturer",
            qualification="MSc",
        )
        self.course = Course.objects.create(
            course_code="ASG101",
            title="Assignment Course",
            credits=3,
            semester=1,
            department=department,
            instructor_name=self.teacher.full_name,
            assigned_teacher=self.teacher,
        )
        self.student = Student.objects.create(
            name="Assignment Student",
            student_id="ASG-001",
            department="ASG",
        )

    def test_assignment_and_submission_relationships(self):
        assignment = Assignment.objects.create(
            course=self.course,
            created_by=self.teacher,
            title="First Assignment",
            description="Complete the exercise.",
            due_date=timezone.now() + timedelta(days=7),
            total_marks=Decimal("100.00"),
        )
        graded_at = timezone.now()
        submission = AssignmentSubmission.objects.create(
            assignment=assignment,
            student=self.student,
            submission_text="My response",
            marks=Decimal("85.00"),
            feedback="Good work.",
            graded_by=self.teacher,
            graded_at=graded_at,
        )

        self.assertEqual(assignment.course, self.course)
        self.assertEqual(assignment.created_by, self.teacher)
        self.assertEqual(assignment.submissions.get(), submission)
        self.assertEqual(submission.assignment, assignment)
        self.assertEqual(submission.student, self.student)
        self.assertEqual(submission.marks, Decimal("85.00"))
        self.assertEqual(submission.graded_by, self.teacher)
        self.assertEqual(submission.graded_at, graded_at)
        self.assertTrue(assignment.created_at)
        self.assertTrue(assignment.updated_at)
        self.assertTrue(submission.submitted_at)

    def test_only_one_submission_per_assignment_and_student(self):
        assignment = Assignment.objects.create(
            course=self.course,
            created_by=self.teacher,
            title="Unique Submission Assignment",
            due_date=timezone.now() + timedelta(days=7),
            total_marks=Decimal("20.00"),
        )
        AssignmentSubmission.objects.create(
            assignment=assignment,
            student=self.student,
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                AssignmentSubmission.objects.create(
                    assignment=assignment,
                    student=self.student,
                )


class ResultWorkflowApiTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(
            name="Computer Science",
            code="CSE",
            status="active",
        )
        self.other_department = Department.objects.create(
            name="Mathematics",
            code="MATH",
            status="active",
        )

        self.admin_user = User.objects.create_user(
            username="result-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.admin_user,
            role="admin",
            status="approved",
        )
        self.admin_client = Client()
        self.admin_client.force_login(self.admin_user)

        self.teacher_user = User.objects.create_user(
            username="result-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.teacher_user,
            role="teacher",
            status="approved",
        )
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Result Teacher",
            email="result-teacher@example.com",
            phone="555-0201",
            gender="other",
            employee_id="T-RESULT-1",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
            status="active",
        )
        self.course = Course.objects.create(
            course_code="CSE401",
            title="Algorithms",
            credits=3,
            semester=4,
            department=self.department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
            assigned_teacher=self.teacher,
        )
        self.teacher_client = Client()
        self.teacher_client.force_login(self.teacher_user)

        self.student_user = User.objects.create_user(
            username="result-student",
            password="test-password",
        )
        self.student = Student.objects.create(
            name="Result Student",
            student_id="RS-101",
            department="CSE",
            semester=4,
        )
        UserProfile.objects.create(
            user=self.student_user,
            role="student",
            status="approved",
            student=self.student,
        )
        self.student_client = Client()
        self.student_client.force_login(self.student_user)
        Enrollment.objects.create(student=self.student, course=self.course)

        self.other_student = Student.objects.create(
            name="Other Result Student",
            student_id="RS-102",
            department="MATH",
            semester=4,
        )
        self.payload = {
            "course": self.course.id,
            "student_id": self.student.student_id,
            "exam_type": "Midterm",
            "marks_obtained": "40",
            "total_marks": "50",
            "exam_date": "2026-12-01",
        }

    def create_result(
        self,
        *,
        student=None,
        course=None,
        teacher=None,
        exam_type="Midterm",
        exam_date=date(2026, 12, 1),
        status="draft",
    ):
        return Result.objects.create(
            student=student or self.student,
            course=course or self.course,
            exam_type=exam_type,
            marks_obtained="40.00",
            total_marks="50.00",
            exam_date=exam_date,
            created_by=teacher or self.teacher,
            status=status,
        )

    def test_new_result_defaults_to_draft_and_teacher_can_submit(self):
        response = self.teacher_client.post(
            "/teacher/results/create/",
            data=json.dumps(self.payload),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        result_id = response.json()["result"]["id"]
        result = Result.objects.get(id=result_id)
        self.assertEqual(result.status, "draft")
        self.assertEqual(response.json()["result"]["status"], "draft")

        submitted = self.teacher_client.post(
            f"/teacher/results/{result_id}/submit/"
        )
        self.assertEqual(submitted.status_code, 200)
        result.refresh_from_db()
        self.assertEqual(result.status, "submitted")
        self.assertFalse(submitted.json()["result"]["editable"])
        listed = self.teacher_client.get("/teacher/results/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.json()["results"][0]["status"], "submitted")
        self.assertFalse(listed.json()["results"][0]["editable"])

        repeated_submission = self.teacher_client.post(
            f"/teacher/results/{result_id}/submit/"
        )
        self.assertEqual(repeated_submission.status_code, 409)

    def test_teacher_cannot_edit_or_delete_submitted_or_published_results(self):
        for status in ("submitted", "published"):
            result = self.create_result(
                status=status,
                exam_date=date(2026, 12, 1 if status == "submitted" else 2),
            )
            with self.subTest(status=status):
                update = self.teacher_client.put(
                    f"/teacher/results/{result.id}/update/",
                    data=json.dumps({
                        "marks_obtained": "45",
                        "total_marks": "50",
                    }),
                    content_type="application/json",
                )
                delete = self.teacher_client.delete(
                    f"/teacher/results/{result.id}/delete/"
                )
                self.assertEqual(update.status_code, 409)
                self.assertEqual(delete.status_code, 409)
                self.assertTrue(Result.objects.filter(id=result.id).exists())

    def test_teacher_cannot_access_another_teachers_course_results(self):
        other_teacher_user = User.objects.create_user(
            username="result-teacher-2",
            password="test-password",
        )
        UserProfile.objects.create(
            user=other_teacher_user,
            role="teacher",
            status="approved",
        )
        other_teacher = Teacher.objects.create(
            user=other_teacher_user,
            full_name="Other Result Teacher",
            email="other-result-teacher@example.com",
            phone="555-0202",
            gender="other",
            employee_id="T-RESULT-2",
            department="MATH",
            designation="Lecturer",
            qualification="MSc",
            status="active",
        )
        other_course = Course.objects.create(
            course_code="MATH401",
            title="Numerical Methods",
            credits=3,
            semester=4,
            department=self.other_department,
            instructor_name=other_teacher.full_name,
            instructor_email=other_teacher.email,
            assigned_teacher=other_teacher,
        )
        Enrollment.objects.create(student=self.other_student, course=other_course)
        other_result = self.create_result(
            student=self.other_student,
            course=other_course,
            teacher=other_teacher,
        )

        list_response = self.teacher_client.get(
            f"/teacher/results/?course={other_course.id}"
        )
        create_response = self.teacher_client.post(
            "/teacher/results/create/",
            data=json.dumps({
                **self.payload,
                "course": other_course.id,
                "student_id": self.other_student.student_id,
            }),
            content_type="application/json",
        )
        update_response = self.teacher_client.put(
            f"/teacher/results/{other_result.id}/update/",
            data=json.dumps({
                "marks_obtained": "45",
                "total_marks": "50",
            }),
            content_type="application/json",
        )
        delete_response = self.teacher_client.delete(
            f"/teacher/results/{other_result.id}/delete/"
        )
        self.assertEqual(list_response.status_code, 403)
        self.assertEqual(create_response.status_code, 403)
        self.assertEqual(update_response.status_code, 403)
        self.assertEqual(delete_response.status_code, 403)

    def test_admin_lists_and_filters_results_and_publishes_submitted_result(self):
        submitted = self.create_result(status="submitted")
        other_course = Course.objects.create(
            course_code="MATH402",
            title="Statistics",
            credits=3,
            semester=4,
            department=self.other_department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
        )
        self.create_result(
            student=self.other_student,
            course=other_course,
            exam_type="Final",
            exam_date=date(2026, 12, 2),
            status="published",
        )
        all_results = self.admin_client.get("/admin/results/")
        self.assertEqual(all_results.status_code, 200)
        self.assertEqual(all_results.json()["total_results"], 2)

        own_course_result = self.admin_client.get(
            "/admin/results/?course={}&student={}&teacher={}&exam_type=Midterm&status=submitted&date=2026-12-01".format(
                self.course.id,
                self.student.id,
                self.teacher.id,
            )
        )
        self.assertEqual(own_course_result.status_code, 200)
        listing = own_course_result.json()
        self.assertEqual(listing["total_results"], 1)
        serialized = listing["results"][0]
        self.assertEqual(serialized["id"], submitted.id)
        self.assertEqual(serialized["department"], self.department.name)
        self.assertEqual(serialized["teacher_name"], self.teacher.full_name)
        self.assertEqual(serialized["employee_id"], self.teacher.employee_id)

        published = self.admin_client.post(
            f"/admin/results/{submitted.id}/publish/"
        )
        self.assertEqual(published.status_code, 200)
        submitted.refresh_from_db()
        self.assertEqual(submitted.status, "published")
        reject_published = self.admin_client.post(
            f"/admin/results/{submitted.id}/reject/"
        )
        self.assertEqual(reject_published.status_code, 409)
        submitted.refresh_from_db()
        self.assertEqual(submitted.status, "published")

    def test_admin_result_filters_reject_invalid_values(self):
        for query in (
            "?course=invalid",
            "?student=0",
            "?teacher=-1",
            "?status=approved",
            "?date=2026-1-01",
        ):
            with self.subTest(query=query):
                response = self.admin_client.get(f"/admin/results/{query}")
                self.assertEqual(response.status_code, 400)

    def test_admin_cannot_publish_draft_and_can_return_submission_to_draft(self):
        draft = self.create_result(status="draft")
        publish_draft = self.admin_client.post(
            f"/admin/results/{draft.id}/publish/"
        )
        self.assertEqual(publish_draft.status_code, 409)
        draft.refresh_from_db()
        self.assertEqual(draft.status, "draft")

        submitted = self.create_result(
            status="submitted",
            exam_date=date(2026, 12, 2),
        )
        reject = self.admin_client.post(
            f"/admin/results/{submitted.id}/reject/"
        )
        self.assertEqual(reject.status_code, 200)
        submitted.refresh_from_db()
        self.assertEqual(submitted.status, "draft")

    def test_only_admin_or_superuser_can_publish_or_reject_results(self):
        submitted = self.create_result(status="submitted")
        result_urls = (
            f"/admin/results/{submitted.id}/publish/",
            f"/admin/results/{submitted.id}/reject/",
        )
        clients = (
            (Client(), 401),
            (self.teacher_client, 403),
            (self.student_client, 403),
        )
        for client, expected_status in clients:
            listing = client.get("/admin/results/")
            self.assertEqual(listing.status_code, expected_status)
            for url in result_urls:
                with self.subTest(url=url, expected_status=expected_status):
                    response = client.post(url)
                    self.assertEqual(response.status_code, expected_status)

        superuser = User.objects.create_superuser(
            username="result-superuser",
            password="test-password",
            email="result-superuser@example.com",
        )
        superuser_client = Client()
        superuser_client.force_login(superuser)
        response = superuser_client.get("/admin/results/")
        self.assertEqual(response.status_code, 200)

    def test_student_sees_only_own_published_results(self):
        published = self.create_result(status="published")
        self.create_result(
            status="draft",
            exam_date=date(2026, 12, 2),
        )
        self.create_result(
            status="submitted",
            exam_date=date(2026, 12, 3),
        )
        self.create_result(
            student=self.other_student,
            status="published",
            exam_date=date(2026, 12, 4),
        )

        response = self.student_client.get("/student/results/")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_results"], 1)
        self.assertEqual(body["summary"]["total"], 1)
        self.assertEqual([result["id"] for result in body["results"]], [published.id])

    def test_marks_validation_and_duplicate_result_conflict(self):
        invalid_payloads = (
            {**self.payload, "marks_obtained": "-1"},
            {**self.payload, "total_marks": "0"},
            {**self.payload, "marks_obtained": "51"},
            {**self.payload, "marks_obtained": "100000", "total_marks": "100000"},
            {**self.payload, "marks_obtained": "1.234"},
            {key: value for key, value in self.payload.items() if key != "marks_obtained"},
            {key: value for key, value in self.payload.items() if key != "total_marks"},
            {**self.payload, "marks_obtained": "NaN"},
        )
        for payload in invalid_payloads:
            with self.subTest(payload=payload):
                response = self.teacher_client.post(
                    "/teacher/results/create/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
        self.assertFalse(Result.objects.exists())

        first = self.teacher_client.post(
            "/teacher/results/create/",
            data=json.dumps(self.payload),
            content_type="application/json",
        )
        duplicate = self.teacher_client.post(
            "/teacher/results/create/",
            data=json.dumps(self.payload),
            content_type="application/json",
        )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(Result.objects.count(), 1)


class ResultStatusMigrationTests(TransactionTestCase):
    migrate_from = ("accounts", "0014_student_academic_year_student_date_of_birth")
    migrate_to = ("accounts", "0015_result_status")

    def setUp(self):
        super().setUp()
        executor = MigrationExecutor(connection)
        executor.migrate([self.migrate_from])
        old_apps = executor.loader.project_state([self.migrate_from]).apps
        User = old_apps.get_model("auth", "User")
        Department = old_apps.get_model("accounts", "Department")
        Teacher = old_apps.get_model("accounts", "Teacher")
        Student = old_apps.get_model("accounts", "Student")
        Course = old_apps.get_model("accounts", "Course")
        Result = old_apps.get_model("accounts", "Result")

        user = User.objects.create(username="migration-teacher")
        department = Department.objects.create(name="Migration", code="MIG")
        teacher = Teacher.objects.create(
            user_id=user.id,
            full_name="Migration Teacher",
            email="migration-teacher@example.com",
            phone="555-0301",
            gender="other",
            department="MIG",
            designation="Lecturer",
            qualification="MSc",
        )
        student = Student.objects.create(
            name="Migration Student",
            student_id="MIG-101",
            department="MIG",
        )
        course = Course.objects.create(
            course_code="MIG101",
            title="Migration Course",
            credits=3,
            semester=1,
            department_id=department.id,
            instructor_name=teacher.full_name,
            instructor_email=teacher.email,
        )
        legacy_result = Result.objects.create(
            student_id=student.id,
            course_id=course.id,
            exam_type="Midterm",
            marks_obtained="40.00",
            total_marks="50.00",
            exam_date=date(2026, 12, 1),
            created_by_id=teacher.id,
        )
        self.legacy_result_id = legacy_result.id

        executor = MigrationExecutor(connection)
        executor.migrate([self.migrate_to])
        new_apps = executor.loader.project_state([self.migrate_to]).apps
        self.ResultAfterMigration = new_apps.get_model("accounts", "Result")

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
        super().tearDown()

    def test_existing_results_are_preserved_as_published(self):
        result = self.ResultAfterMigration.objects.get(id=self.legacy_result_id)
        self.assertEqual(result.status, "published")
        self.assertEqual(str(result.marks_obtained), "40.00")
        self.assertEqual(str(result.total_marks), "50.00")


class TeacherPanelApiTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(
            name="Computer Science", code="CSE", status="active"
        )
        self.teacher_user = User.objects.create_user(
            username="teacher1", password="test-password"
        )
        UserProfile.objects.create(
            user=self.teacher_user, role="teacher", status="approved"
        )
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Nadia Rahman",
            email="nadia@example.com",
            phone="555-0100",
            gender="female",
            department="CSE",
            designation="Assistant Professor",
            qualification="MSc",
            status="active",
        )
        self.course = Course.objects.create(
            course_code="CSE101",
            title="Programming",
            credits=3,
            semester=1,
            department=self.department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
            assigned_teacher=self.teacher,
        )
        self.other_course = Course.objects.create(
            course_code="CSE102",
            title="Database",
            credits=3,
            semester=2,
            department=self.department,
            instructor_name="Other",
            instructor_email="other@example.com",
        )
        self.student = Student.objects.create(
            name="Student One", student_id="S-201", department="CSE",
            semester=1, status="active", email="student@example.com"
        )
        Enrollment.objects.create(student=self.student, course=self.course)
        self.client.login(username="teacher1", password="test-password")

    def test_teacher_dashboard_and_course_isolation(self):
        response = self.client.get("/teacher/dashboard/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["my_courses_count"], 1)
        self.assertEqual(response.json()["my_students_count"], 1)
        courses = self.client.get("/teacher/courses/")
        self.assertEqual(courses.status_code, 200)
        self.assertEqual(courses.json()["total_courses"], 1)
        denied = self.client.get(f"/teacher/courses/{self.other_course.id}/")
        self.assertEqual(denied.status_code, 403)

    def test_attendance_create_update_and_enrollment_validation(self):
        payload = {
            "course": self.course.id,
            "date": "2026-12-20",
            "records": [{"student_id": self.student.student_id, "status": "present"}],
        }
        created = self.client.post(
            "/teacher/attendance/mark/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 200)
        record = Attendance.objects.get(student=self.student, course=self.course)
        self.assertEqual(record.status, "present")

        payload["records"][0]["status"] = "late"
        updated = self.client.post(
            "/teacher/attendance/mark/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        record.refresh_from_db()
        self.assertEqual(record.status, "late")
        self.assertEqual(
            Attendance.objects.filter(
                student=self.student,
                course=self.course,
                date="2026-12-20",
            ).count(),
            1,
        )

        payload["records"][0]["status"] = "invalid"
        invalid = self.client.post(
            "/teacher/attendance/mark/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(invalid.status_code, 400)
        record.refresh_from_db()
        self.assertEqual(record.status, "late")

    def test_teacher_cannot_mark_attendance_for_another_teachers_course(self):
        other_teacher_user = User.objects.create_user(
            username="teacher2",
            password="test-password",
        )
        UserProfile.objects.create(
            user=other_teacher_user,
            role="teacher",
            status="approved",
        )
        other_teacher = Teacher.objects.create(
            user=other_teacher_user,
            full_name="Other Teacher",
            email="other-teacher@example.com",
            phone="555-0101",
            gender="other",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
        )
        self.other_course.assigned_teacher = other_teacher
        self.other_course.save(update_fields=["assigned_teacher"])

        response = self.client.post(
            "/teacher/attendance/mark/",
            data=json.dumps({
                "course": self.other_course.id,
                "date": "2026-12-20",
                "records": [{
                    "student_id": self.student.student_id,
                    "status": "present",
                }],
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)
        self.assertFalse(Attendance.objects.filter(course=self.other_course).exists())

    def test_invalid_bulk_attendance_does_not_partially_save(self):
        unenrolled_student = Student.objects.create(
            name="Unenrolled Student",
            student_id="S-202",
            department="CSE",
            semester=1,
        )
        response = self.client.post(
            "/teacher/attendance/mark/",
            data=json.dumps({
                "course": self.course.id,
                "date": "2026-12-21",
                "records": [
                    {"student_id": self.student.student_id, "status": "present"},
                    {"student_id": unenrolled_student.student_id, "status": "late"},
                ],
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(
            Attendance.objects.filter(course=self.course, date="2026-12-21").exists()
        )

    def test_result_create_update_delete_and_summary(self):
        payload = {
            "course": self.course.id,
            "student_id": self.student.student_id,
            "exam_type": "Midterm",
            "marks_obtained": 40,
            "total_marks": 50,
            "exam_date": "2026-12-20",
        }
        created = self.client.post(
            "/teacher/results/create/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201)
        result_id = created.json()["result"]["id"]
        updated = self.client.put(
            f"/teacher/results/{result_id}/update/",
            data=json.dumps({
                "exam_type": "Midterm",
                "marks_obtained": 45,
                "total_marks": 50,
                "exam_date": "2026-12-20",
            }),
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        summary = self.client.get("/teacher/results/summary/")
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.json()["average_score"], 90.0)
        deleted = self.client.delete(
            f"/teacher/results/{result_id}/delete/"
        )
        self.assertEqual(deleted.status_code, 200)

    def test_assignment_create_list_update_submissions_and_grading(self):
        payload = {
            "course": self.course.id,
            "title": "Lab Assignment",
            "description": "Complete the lab work.",
            "due_date": "2026-12-20T12:00:00+00:00",
            "total_marks": "20.00",
            "created_by": 999999,
        }
        created = self.client.post(
            "/teacher/assignments/",
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.assertEqual(created.status_code, 201)
        assignment_data = created.json()["assignment"]
        assignment = Assignment.objects.get(pk=assignment_data["id"])
        self.assertEqual(assignment.created_by, self.teacher)
        self.assertEqual(assignment.course, self.course)
        self.assertEqual(assignment_data["title"], "Lab Assignment")

        listed = self.client.get("/teacher/assignments/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.json()["total_assignments"], 1)
        self.assertEqual(listed.json()["assignments"][0]["id"], assignment.id)

        updated = self.client.put(
            f"/teacher/assignments/{assignment.id}/",
            data=json.dumps({"title": "Updated Lab", "total_marks": "25.00"}),
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        assignment.refresh_from_db()
        self.assertEqual(assignment.title, "Updated Lab")
        self.assertEqual(assignment.total_marks, Decimal("25.00"))

        submission = AssignmentSubmission.objects.create(
            assignment=assignment,
            student=self.student,
            submission_text="Student response",
        )
        submissions = self.client.get(
            f"/teacher/assignments/{assignment.id}/submissions/"
        )
        self.assertEqual(submissions.status_code, 200)
        self.assertEqual(submissions.json()["total_submissions"], 1)
        self.assertEqual(
            submissions.json()["submissions"][0]["student_id"],
            self.student.student_id,
        )

        graded = self.client.put(
            f"/teacher/assignment-submissions/{submission.id}/grade/",
            data=json.dumps({
                "marks": "23.50",
                "feedback": "Strong work.",
                "graded_by": 999999,
            }),
            content_type="application/json",
        )
        self.assertEqual(graded.status_code, 200)
        submission.refresh_from_db()
        self.assertEqual(submission.marks, Decimal("23.50"))
        self.assertEqual(submission.feedback, "Strong work.")
        self.assertEqual(submission.graded_by, self.teacher)
        self.assertIsNotNone(submission.graded_at)

    def test_assignment_and_grade_validation(self):
        missing_title = self.client.post(
            "/teacher/assignments/",
            data=json.dumps({
                "course": self.course.id,
                "due_date": "2026-12-20T12:00:00+00:00",
                "total_marks": "20",
            }),
            content_type="application/json",
        )
        invalid_date = self.client.post(
            "/teacher/assignments/",
            data=json.dumps({
                "course": self.course.id,
                "title": "Bad Date",
                "due_date": "not-a-date",
                "total_marks": "20",
            }),
            content_type="application/json",
        )
        invalid_total = self.client.post(
            "/teacher/assignments/",
            data=json.dumps({
                "course": self.course.id,
                "title": "Bad Total",
                "due_date": "2026-12-20T12:00:00+00:00",
                "total_marks": "0",
            }),
            content_type="application/json",
        )
        self.assertEqual(missing_title.status_code, 400)
        self.assertEqual(invalid_date.status_code, 400)
        self.assertEqual(invalid_total.status_code, 400)
        self.assertFalse(Assignment.objects.exists())

        assignment = Assignment.objects.create(
            course=self.course,
            created_by=self.teacher,
            title="Grade Validation",
            due_date=timezone.now() + timedelta(days=1),
            total_marks=Decimal("20.00"),
        )
        submission = AssignmentSubmission.objects.create(
            assignment=assignment,
            student=self.student,
        )
        for marks in ("-1", "20.01"):
            with self.subTest(marks=marks):
                response = self.client.put(
                    f"/teacher/assignment-submissions/{submission.id}/grade/",
                    data=json.dumps({"marks": marks}),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
        submission.refresh_from_db()
        self.assertIsNone(submission.marks)
        self.assertIsNone(submission.graded_by)

    def test_assignment_endpoints_require_an_approved_teacher(self):
        assignment = Assignment.objects.create(
            course=self.course,
            created_by=self.teacher,
            title="Private Assignment",
            due_date=timezone.now() + timedelta(days=1),
            total_marks=Decimal("10.00"),
        )
        submission = AssignmentSubmission.objects.create(
            assignment=assignment,
            student=self.student,
        )
        paths = (
            ("GET", "/teacher/assignments/"),
            ("POST", "/teacher/assignments/"),
            ("PUT", f"/teacher/assignments/{assignment.id}/"),
            ("GET", f"/teacher/assignments/{assignment.id}/submissions/"),
            ("PUT", f"/teacher/assignment-submissions/{submission.id}/grade/"),
        )

        self.client.logout()
        for method, path in paths:
            with self.subTest(role="anonymous", method=method, path=path):
                response = getattr(self.client, method.lower())(path)
                self.assertEqual(response.status_code, 401)

        student_user = User.objects.create_user(
            username="assignment-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=student_user,
            role="student",
            status="approved",
            student=self.student,
        )
        self.client.login(username="assignment-student", password="test-password")
        for method, path in paths:
            with self.subTest(role="student", method=method, path=path):
                response = getattr(self.client, method.lower())(path)
                self.assertEqual(response.status_code, 403)

    def test_teacher_cannot_access_another_teachers_assignments_or_submissions(self):
        other_teacher_user = User.objects.create_user(
            username="assignment-teacher-2",
            password="test-password",
        )
        UserProfile.objects.create(
            user=other_teacher_user,
            role="teacher",
            status="approved",
        )
        other_teacher = Teacher.objects.create(
            user=other_teacher_user,
            full_name="Other Assignment Teacher",
            email="other-assignment-teacher@example.com",
            phone="555-0102",
            gender="other",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
        )
        self.other_course.assigned_teacher = other_teacher
        self.other_course.save(update_fields=["assigned_teacher"])
        other_assignment = Assignment.objects.create(
            course=self.other_course,
            created_by=other_teacher,
            title="Other Teacher Assignment",
            due_date=timezone.now() + timedelta(days=1),
            total_marks=Decimal("15.00"),
        )
        other_submission = AssignmentSubmission.objects.create(
            assignment=other_assignment,
            student=self.student,
        )

        rejected_course = self.client.post(
            "/teacher/assignments/",
            data=json.dumps({
                "course": self.other_course.id,
                "title": "Unauthorized Assignment",
                "due_date": "2026-12-20T12:00:00+00:00",
                "total_marks": "10",
            }),
            content_type="application/json",
        )
        rejected_update = self.client.put(
            f"/teacher/assignments/{other_assignment.id}/",
            data=json.dumps({"title": "Changed"}),
            content_type="application/json",
        )
        rejected_submissions = self.client.get(
            f"/teacher/assignments/{other_assignment.id}/submissions/"
        )
        rejected_grade = self.client.put(
            f"/teacher/assignment-submissions/{other_submission.id}/grade/",
            data=json.dumps({"marks": "5"}),
            content_type="application/json",
        )

        self.assertEqual(rejected_course.status_code, 403)
        self.assertEqual(rejected_update.status_code, 403)
        self.assertEqual(rejected_submissions.status_code, 403)
        self.assertEqual(rejected_grade.status_code, 403)
        other_submission.refresh_from_db()
        self.assertIsNone(other_submission.marks)

    def test_pending_inactive_and_unassigned_rejections(self):
        self.teacher.status = "inactive"
        self.teacher.save()
        response = self.client.get("/teacher/dashboard/")
        self.assertEqual(response.status_code, 403)

        self.teacher.status = "active"
        self.teacher.save()
        profile = self.teacher_user.userprofile
        profile.status = "pending"
        profile.save()
        response = self.client.get("/teacher/dashboard/")
        self.assertEqual(response.status_code, 403)


class DashboardApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="dashboard-admin",
            password="test-password",
        )
        UserProfile.objects.create(user=self.admin, role="admin")
        self.client.login(username="dashboard-admin", password="test-password")

    def test_dashboard_requires_admin_role(self):
        self.client.logout()
        self.assertEqual(
            self.client.get("/admin/dashboard/").status_code,
            401,
        )

        teacher = User.objects.create_user(
            username="dashboard-teacher",
            password="test-password",
        )
        UserProfile.objects.create(user=teacher, role="teacher")
        self.client.login(username="dashboard-teacher", password="test-password")
        self.assertEqual(
            self.client.get("/admin/dashboard/").status_code,
            403,
        )

        student = User.objects.create_user(
            username="dashboard-student",
            password="test-password",
        )
        UserProfile.objects.create(user=student, role="student")
        self.client.force_login(student)
        self.assertEqual(
            self.client.get("/admin/dashboard/").status_code,
            403,
        )

        superuser = User.objects.create_superuser(
            username="dashboard-superuser",
            email="dashboard-superuser@example.com",
            password="test-password",
        )
        self.client.force_login(superuser)
        self.assertEqual(
            self.client.get("/admin/dashboard/").status_code,
            200,
        )

    def test_dashboard_returns_count_contract_and_zero_empty_metrics(self):
        department = Department.objects.create(
            name="Dashboard Department",
            code="DSH",
        )
        Student.objects.create(
            name="Active Student",
            student_id="DSH-001",
            department=department.name,
            semester=1,
            status="active",
        )
        Student.objects.create(
            name="Inactive Student",
            student_id="DSH-002",
            department=department.name,
            semester=2,
            status="inactive",
        )
        approved_teacher = User.objects.create_user(
            username="approved-dashboard-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=approved_teacher,
            role="teacher",
            status="approved",
        )
        pending_teacher = User.objects.create_user(
            username="pending-dashboard-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=pending_teacher,
            role="teacher",
            status="pending",
        )
        Course.objects.create(
            course_code="DSH101",
            title="Dashboard Course",
            credits=3,
            semester=1,
            department=department,
            instructor_name="Dashboard Teacher",
        )
        Notice.objects.create(
            title="Dashboard Notice",
            message="A real dashboard test notice",
            created_by=self.admin,
        )

        response = self.client.get("/admin/dashboard/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "success": True,
                "dashboard": {
                    "total_students": 2,
                    "total_active_students": 1,
                    "total_teachers": 1,
                    "total_departments": 1,
                    "total_courses": 1,
                    "total_notices": 1,
                    "pending_teachers": 1,
                    "attendance_rate": None,
                    "average_score": 0,
                    "pass_rate": 0,
                },
            },
        )

    def test_dashboard_metrics_use_only_published_results(self):
        department = Department.objects.create(
            name="Dashboard Performance",
            code="DSP",
        )
        student = Student.objects.create(
            name="Dashboard Result Student",
            student_id="DSP-001",
            department=department.name,
            semester=1,
        )
        teacher_user = User.objects.create_user(
            username="dashboard-result-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher_user,
            role="teacher",
            status="approved",
        )
        teacher = Teacher.objects.create(
            user=teacher_user,
            full_name="Dashboard Result Teacher",
            email="dashboard-result-teacher@example.com",
            phone="555-0401",
            gender="other",
            employee_id="T-DASH-1",
            department=department.name,
            designation="Lecturer",
            qualification="MSc",
        )
        course = Course.objects.create(
            course_code="DSP101",
            title="Dashboard Performance",
            credits=3,
            semester=1,
            department=department,
            instructor_name=teacher.full_name,
            instructor_email=teacher.email,
        )
        Result.objects.create(
            student=student,
            course=course,
            exam_type="Published",
            marks_obtained="45",
            total_marks="50",
            exam_date=date(2026, 12, 1),
            status="published",
            created_by=teacher,
        )
        Result.objects.create(
            student=student,
            course=course,
            exam_type="Draft",
            marks_obtained="100",
            total_marks="100",
            exam_date=date(2026, 12, 2),
            status="draft",
            created_by=teacher,
        )
        Result.objects.create(
            student=student,
            course=course,
            exam_type="Submitted",
            marks_obtained="0",
            total_marks="100",
            exam_date=date(2026, 12, 3),
            status="submitted",
            created_by=teacher,
        )

        response = self.client.get("/admin/dashboard/")

        self.assertEqual(response.status_code, 200)
        dashboard = response.json()["dashboard"]
        self.assertEqual(dashboard["total_students"], 1)
        self.assertEqual(dashboard["total_active_students"], 1)
        self.assertEqual(dashboard["total_teachers"], 1)
        self.assertEqual(dashboard["total_departments"], 1)
        self.assertEqual(dashboard["total_courses"], 1)
        self.assertEqual(dashboard["total_notices"], 0)
        self.assertEqual(dashboard["pending_teachers"], 0)
        self.assertIsNone(dashboard["attendance_rate"])
        self.assertEqual(dashboard["average_score"], 90.0)
        self.assertEqual(dashboard["pass_rate"], 100.0)


class PublishedResultAnalyticsApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="analytics-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.admin,
            role="admin",
            status="approved",
        )

        self.department = Department.objects.create(
            name="Analytics Department",
            code="ANL",
        )
        self.teacher_user = User.objects.create_user(
            username="analytics-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.teacher_user,
            role="teacher",
            status="approved",
        )
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Analytics Teacher",
            email="analytics-teacher@example.com",
            phone="555-0410",
            gender="other",
            employee_id="T-ANL-1",
            department=self.department.name,
            designation="Lecturer",
            qualification="MSc",
        )
        self.course = Course.objects.create(
            course_code="ANL101",
            title="Analytics Course",
            credits=3,
            semester=1,
            department=self.department,
            instructor_name=self.teacher.full_name,
            instructor_email=self.teacher.email,
        )
        self.student = Student.objects.create(
            name="Analytics Student",
            student_id="ANL-001",
            department=self.department.name,
            semester=1,
        )

        self.admin_client = Client()
        self.admin_client.force_login(self.admin)

    def create_result(
        self,
        exam_type,
        marks_obtained,
        total_marks,
        exam_date,
        status="published",
    ):
        return Result.objects.create(
            student=self.student,
            course=self.course,
            exam_type=exam_type,
            marks_obtained=marks_obtained,
            total_marks=total_marks,
            exam_date=exam_date,
            status=status,
            created_by=self.teacher,
        )

    def test_performance_trend_uses_published_results_and_groups_by_month(self):
        self.create_result(
            "December High",
            "40",
            "50",
            date(2025, 12, 10),
        )
        self.create_result(
            "December Threshold",
            "25",
            "50",
            date(2025, 12, 20),
        )
        self.create_result(
            "January Below Threshold",
            "49",
            "100",
            date(2026, 1, 5),
        )
        self.create_result(
            "Unpublished Draft",
            "100",
            "100",
            date(2025, 12, 15),
            status="draft",
        )
        self.create_result(
            "Unpublished Submission",
            "100",
            "100",
            date(2026, 1, 10),
            status="submitted",
        )

        response = self.admin_client.get(
            "/admin/reports/performance-trend/"
        )

        self.assertEqual(response.status_code, 200)
        body = response.json()["performance_trend"]
        self.assertTrue(body["available"])
        self.assertEqual(
            body["message"],
            "Published result analytics loaded successfully.",
        )
        self.assertEqual(body["data"], {
            "total_published_results": 3,
            "average_score": 57.0,
            "pass_rate": 66.67,
            "monthly_trend": [
                {
                    "month": "2025-12",
                    "total_results": 2,
                    "average_score": 65.0,
                    "pass_rate": 100.0,
                },
                {
                    "month": "2026-01",
                    "total_results": 1,
                    "average_score": 49.0,
                    "pass_rate": 0,
                },
            ],
        })

    def test_empty_dataset_returns_zero_metrics_and_no_months(self):
        response = self.admin_client.get(
            "/admin/reports/performance-trend/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["performance_trend"]["data"],
            {
                "total_published_results": 0,
                "average_score": 0,
                "pass_rate": 0,
                "monthly_trend": [],
            },
        )

    def test_zero_total_marks_do_not_divide_by_zero(self):
        self.create_result(
            "Zero Maximum",
            "0",
            "0",
            date(2026, 2, 1),
        )

        response = self.admin_client.get(
            "/admin/reports/performance-trend/"
        )

        self.assertEqual(response.status_code, 200)
        data = response.json()["performance_trend"]["data"]
        self.assertEqual(data["total_published_results"], 1)
        self.assertEqual(data["average_score"], 0)
        self.assertEqual(data["pass_rate"], 0)
        self.assertEqual(data["monthly_trend"], [{
            "month": "2026-02",
            "total_results": 1,
            "average_score": 0,
            "pass_rate": 0,
        }])

    def test_performance_analytics_are_admin_and_superuser_only(self):
        anonymous_response = Client().get(
            "/admin/reports/performance-trend/"
        )
        self.assertEqual(anonymous_response.status_code, 401)

        teacher_client = Client()
        teacher_client.force_login(self.teacher_user)
        self.assertEqual(
            teacher_client.get(
                "/admin/reports/performance-trend/"
            ).status_code,
            403,
        )

        student_user = User.objects.create_user(
            username="analytics-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=student_user,
            role="student",
            status="approved",
            student=self.student,
        )
        student_client = Client()
        student_client.force_login(student_user)
        self.assertEqual(
            student_client.get(
                "/admin/reports/performance-trend/"
            ).status_code,
            403,
        )

        superuser = User.objects.create_superuser(
            username="analytics-superuser",
            email="analytics-superuser@example.com",
            password="test-password",
        )
        superuser_client = Client()
        superuser_client.force_login(superuser)
        self.assertEqual(
            superuser_client.get(
                "/admin/reports/performance-trend/"
            ).status_code,
            200,
        )


class AdminAttendanceApiTests(TestCase):
    admin_paths = (
        "/admin/attendance/",
        "/admin/attendance/summary/",
        "/admin/reports/attendance-status/",
    )

    def setUp(self):
        self.admin = User.objects.create_user(
            username="attendance-admin",
            password="test-password",
        )
        UserProfile.objects.create(user=self.admin, role="admin")
        self.client.login(username="attendance-admin", password="test-password")

        self.department = Department.objects.create(
            name="Attendance Computing",
            code="ATC",
        )
        self.other_department = Department.objects.create(
            name="Attendance Engineering",
            code="ATE",
        )
        self.teacher = self.create_teacher(
            "attendance-teacher",
            "Amina Teacher",
            "EMP-AT-1",
            self.department.name,
        )
        self.other_teacher = self.create_teacher(
            "attendance-teacher-two",
            "Rafi Teacher",
            "EMP-AT-2",
            self.other_department.name,
        )
        self.student = Student.objects.create(
            name="Nila Student",
            student_id="AT-ST-1",
            department=self.department.name,
            semester=2,
        )
        self.other_student = Student.objects.create(
            name="Rayan Student",
            student_id="AT-ST-2",
            department=self.other_department.name,
            semester=3,
        )
        self.course = self.create_course(
            "ATC101",
            "Attendance Basics",
            self.department,
            self.teacher,
        )
        self.other_course = self.create_course(
            "ATE201",
            "Attendance Engineering",
            self.other_department,
            self.other_teacher,
        )
        self.present_record = Attendance.objects.create(
            student=self.student,
            course=self.course,
            date=date(2026, 12, 1),
            status="present",
            marked_by=self.teacher,
        )
        self.absent_record = Attendance.objects.create(
            student=self.other_student,
            course=self.course,
            date=date(2026, 12, 2),
            status="absent",
            marked_by=self.teacher,
        )
        self.late_record = Attendance.objects.create(
            student=self.student,
            course=self.other_course,
            date=date(2026, 12, 1),
            status="late",
            marked_by=self.other_teacher,
        )

    def create_teacher(self, username, full_name, employee_id, department):
        user = User.objects.create_user(
            username=username,
            password="test-password",
        )
        UserProfile.objects.create(
            user=user,
            role="teacher",
            status="approved",
        )
        return Teacher.objects.create(
            user=user,
            full_name=full_name,
            email=f"{username}@example.com",
            phone="555-0101",
            gender="other",
            employee_id=employee_id,
            department=department,
            designation="Lecturer",
            qualification="MSc",
        )

    def create_course(self, code, title, department, teacher):
        return Course.objects.create(
            course_code=code,
            title=title,
            credits=3,
            semester=1,
            department=department,
            instructor_name=teacher.full_name,
            instructor_email=teacher.email,
            assigned_teacher=teacher,
        )

    def test_admin_and_superuser_can_access_read_only_attendance_endpoints(self):
        for path in self.admin_paths:
            with self.subTest(role="admin", path=path):
                self.assertEqual(self.client.get(path).status_code, 200)

        superuser = User.objects.create_superuser(
            username="attendance-superuser",
            email="attendance-superuser@example.com",
            password="test-password",
        )
        superuser_client = Client()
        superuser_client.force_login(superuser)
        for path in self.admin_paths:
            with self.subTest(role="superuser", path=path):
                self.assertEqual(superuser_client.get(path).status_code, 200)

    def test_anonymous_teacher_and_student_cannot_access_admin_attendance(self):
        self.client.logout()
        for path in self.admin_paths:
            with self.subTest(role="anonymous", path=path):
                self.assertEqual(self.client.get(path).status_code, 401)

        teacher_client = Client()
        teacher_client.login(
            username="attendance-teacher",
            password="test-password",
        )
        student_user = User.objects.create_user(
            username="attendance-student",
            password="test-password",
        )
        UserProfile.objects.create(
            user=student_user,
            role="student",
            status="approved",
            student=self.student,
        )
        student_client = Client()
        student_client.login(
            username="attendance-student",
            password="test-password",
        )
        for role, client in (
            ("teacher", teacher_client),
            ("student", student_client),
        ):
            for path in self.admin_paths:
                with self.subTest(role=role, path=path):
                    self.assertEqual(client.get(path).status_code, 403)

    def test_admin_can_view_records_across_courses_and_marking_teachers(self):
        response = self.client.get("/admin/attendance/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_records"], 3)
        records = {record["id"]: record for record in body["attendance"]}
        self.assertEqual(set(records), {
            self.present_record.id,
            self.absent_record.id,
            self.late_record.id,
        })
        self.assertEqual(
            {
                records[self.present_record.id]["department"],
                records[self.late_record.id]["department"],
            },
            {self.department.name, self.other_department.name},
        )
        self.assertEqual(records[self.present_record.id], {
            "id": self.present_record.id,
            "student_pk": self.student.pk,
            "student_name": self.student.name,
            "student_id": self.student.student_id,
            "course_id": self.course.pk,
            "course_title": self.course.title,
            "course_code": self.course.course_code,
            "department": self.department.name,
            "date": "2026-12-01",
            "status": "present",
            "teacher_id": self.teacher.pk,
            "teacher_name": self.teacher.full_name,
            "teacher_employee_id": self.teacher.employee_id,
        })
        self.assertEqual(
            records[self.late_record.id]["teacher_employee_id"],
            self.other_teacher.employee_id,
        )

    def test_admin_attendance_filters_work_individually_and_together(self):
        test_cases = (
            ({"course": self.course.pk}, {self.present_record.id, self.absent_record.id}),
            ({"student": self.student.pk}, {self.present_record.id, self.late_record.id}),
            ({"teacher": self.other_teacher.pk}, {self.late_record.id}),
            ({"date": "2026-12-02"}, {self.absent_record.id}),
            ({"status": "late"}, {self.late_record.id}),
            (
                {
                    "course": self.course.pk,
                    "student": self.student.pk,
                    "teacher": self.teacher.pk,
                    "date": "2026-12-01",
                    "status": "present",
                },
                {self.present_record.id},
            ),
        )
        for filters, expected_ids in test_cases:
            with self.subTest(filters=filters):
                response = self.client.get("/admin/attendance/", filters)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    {record["id"] for record in response.json()["attendance"]},
                    expected_ids,
                )

    def test_admin_attendance_filters_validate_values_and_resources(self):
        test_cases = (
            ({"course": "invalid"}, 400),
            ({"student": "0"}, 400),
            ({"teacher": "999999"}, 404),
            ({"course": "999999"}, 404),
            ({"date": "2026-2-1"}, 400),
            ({"status": "on_time"}, 400),
        )
        for filters, expected_status in test_cases:
            with self.subTest(filters=filters):
                response = self.client.get("/admin/attendance/", filters)
                self.assertEqual(response.status_code, expected_status)
                self.assertIn("error", response.json())

    def test_admin_attendance_summary_has_overall_course_and_student_counts(self):
        response = self.client.get("/admin/attendance/summary/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_records"], 3)
        self.assertEqual(body["present"], 1)
        self.assertEqual(body["absent"], 1)
        self.assertEqual(body["late"], 1)
        self.assertEqual(body["attendance_percentage"], 33.33)
        course_summaries = {
            summary["course_id"]: summary
            for summary in body["course_wise_summary"]
        }
        self.assertEqual(course_summaries[self.course.pk], {
            "course_id": self.course.pk,
            "course_title": self.course.title,
            "course_code": self.course.course_code,
            "total_records": 2,
            "present": 1,
            "absent": 1,
            "late": 0,
            "attendance_percentage": 50.0,
        })
        self.assertEqual(
            course_summaries[self.other_course.pk]["attendance_percentage"],
            0,
        )
        student_summaries = {
            summary["student_id"]: summary
            for summary in body["student_wise_summary"]
        }
        self.assertEqual(student_summaries[self.student.student_id], {
            "student_pk": self.student.pk,
            "student_name": self.student.name,
            "student_id": self.student.student_id,
            "total_records": 2,
            "present": 1,
            "absent": 0,
            "late": 1,
            "attendance_percentage": 50.0,
        })
        self.assertEqual(
            student_summaries[self.other_student.student_id]["attendance_percentage"],
            0,
        )

    def test_admin_attendance_summary_returns_zero_percentages_without_records(self):
        Attendance.objects.all().delete()

        response = self.client.get("/admin/attendance/summary/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["total_records"], 0)
        self.assertEqual(body["present"], 0)
        self.assertEqual(body["absent"], 0)
        self.assertEqual(body["late"], 0)
        self.assertEqual(body["attendance_percentage"], 0)
        self.assertEqual(
            {summary["course_id"] for summary in body["course_wise_summary"]},
            {self.course.pk, self.other_course.pk},
        )
        self.assertTrue(all(
            summary["total_records"] == 0
            and summary["present"] == 0
            and summary["absent"] == 0
            and summary["late"] == 0
            and summary["attendance_percentage"] == 0
            for summary in body["course_wise_summary"]
        ))
        self.assertEqual(
            {summary["student_pk"] for summary in body["student_wise_summary"]},
            {self.student.pk, self.other_student.pk},
        )
        self.assertTrue(all(
            summary["total_records"] == 0
            and summary["present"] == 0
            and summary["absent"] == 0
            and summary["late"] == 0
            and summary["attendance_percentage"] == 0
            for summary in body["student_wise_summary"]
        ))

    def test_admin_attendance_endpoints_are_read_only(self):
        for path in self.admin_paths:
            with self.subTest(path=path):
                self.assertEqual(self.client.post(path).status_code, 405)


class ReportApiTests(TestCase):
    report_paths = (
        "/admin/reports/overview/",
        "/admin/reports/department-summary/",
        "/admin/reports/department-comparison/",
        "/admin/reports/performance-trend/",
        "/admin/reports/attendance-status/",
    )

    def setUp(self):
        self.admin = User.objects.create_user(
            username="report-admin",
            password="test-password",
        )
        UserProfile.objects.create(user=self.admin, role="admin")
        self.client.login(username="report-admin", password="test-password")

        self.department = Department.objects.create(
            name="Report Department",
            code="RPT",
        )
        Student.objects.create(
            name="Active Student",
            student_id="RPT-001",
            department=self.department.name,
            semester=1,
            status="active",
        )
        Student.objects.create(
            name="Inactive Student",
            student_id="RPT-002",
            department=self.department.name,
            semester=1,
            status="inactive",
        )
        self.teacher_user = User.objects.create_user(
            username="report-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.teacher_user,
            role="teacher",
            status="approved",
        )
        Teacher.objects.create(
            user=self.teacher_user,
            full_name="Report Teacher",
            email="report-teacher@example.com",
            phone="555-0100",
            gender="other",
            department=self.department.name,
            designation="Lecturer",
            qualification="MSc",
            experience=0,
            status="active",
        )
        Course.objects.create(
            course_code="RPT101",
            title="Reporting Basics",
            credits=3,
            semester=1,
            department=self.department,
            instructor_name="Report Teacher",
            instructor_email="report-teacher@example.com",
        )

    def test_report_endpoints_require_admin_role(self):
        self.client.logout()
        for path in self.report_paths:
            with self.subTest(role="anonymous", path=path):
                self.assertEqual(self.client.get(path).status_code, 401)

        teacher = User.objects.create_user(
            username="report-reader",
            password="test-password",
        )
        UserProfile.objects.create(user=teacher, role="teacher")
        self.client.login(username="report-reader", password="test-password")
        for path in self.report_paths:
            with self.subTest(role="teacher", path=path):
                self.assertEqual(self.client.get(path).status_code, 403)

    def test_overview_returns_actual_counts_and_existing_contract(self):
        response = self.client.get("/admin/reports/overview/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["success"], True)
        self.assertEqual(
            body["reports"]["overview"],
            {
                "total_students": 2,
                "active_students": 1,
                "total_teachers": 1,
                "total_departments": 1,
                "total_courses": 1,
            },
        )
        reports = body["reports"]
        self.assertTrue(reports["performance_trend"]["available"])
        self.assertEqual(reports["performance_trend"]["data"]["total_published_results"], 0)
        self.assertTrue(reports["attendance_status"]["available"])
        self.assertEqual(reports["attendance_status"]["data"]["total_records"], 0)
        self.assertEqual(reports["average_score"], 0)
        self.assertEqual(reports["pass_rate"], 0)
        self.assertIn("loaded successfully", reports["message"])

    def test_overview_returns_published_result_and_attendance_analytics(self):
        teacher = Teacher.objects.get(user=self.teacher_user)
        student = Student.objects.get(student_id="RPT-001")
        course = Course.objects.get(course_code="RPT101")
        Result.objects.create(
            student=student,
            course=course,
            exam_type="Midterm",
            marks_obtained=Decimal("45.00"),
            total_marks=Decimal("50.00"),
            exam_date=date(2026, 1, 1),
            status="published",
            created_by=teacher,
        )
        Result.objects.create(
            student=student,
            course=course,
            exam_type="Final",
            marks_obtained=Decimal("15.00"),
            total_marks=Decimal("50.00"),
            exam_date=date(2026, 1, 2),
            status="published",
            created_by=teacher,
        )
        Attendance.objects.create(
            student=student,
            course=course,
            date=date(2026, 1, 1),
            status="present",
            marked_by=teacher,
        )
        Attendance.objects.create(
            student=student,
            course=course,
            date=date(2026, 1, 2),
            status="absent",
            marked_by=teacher,
        )

        response = self.client.get("/admin/reports/overview/")

        self.assertEqual(response.status_code, 200)
        reports = response.json()["reports"]
        self.assertEqual(reports["average_score"], 60)
        self.assertEqual(reports["pass_rate"], 50)
        self.assertEqual(
            reports["performance_trend"],
            {
                "available": True,
                "message": "Published result analytics loaded successfully.",
                "data": {
                    "total_published_results": 2,
                    "average_score": 60,
                    "pass_rate": 50,
                    "monthly_trend": [{
                        "month": "2026-01",
                        "total_results": 2,
                        "average_score": 60,
                        "pass_rate": 50,
                    }],
                },
            },
        )
        attendance = reports["attendance_status"]
        self.assertTrue(attendance["available"])
        self.assertEqual(attendance["message"], "Attendance summary loaded successfully.")
        self.assertEqual(attendance["data"]["total_records"], 2)
        self.assertEqual(attendance["data"]["present"], 1)
        self.assertEqual(attendance["data"]["absent"], 1)
        self.assertEqual(attendance["data"]["attendance_percentage"], 50)

    def test_department_summary_and_comparison_return_real_counts(self):
        summary_response = self.client.get(
            "/admin/reports/department-summary/"
        )
        comparison_response = self.client.get(
            "/admin/reports/department-comparison/"
        )

        self.assertEqual(summary_response.status_code, 200)
        summary_body = summary_response.json()
        self.assertEqual(summary_body["total_departments"], 1)
        self.assertEqual(
            summary_body["summary"],
            [{
                "department": "RPT",
                "department_name": "Report Department",
                "students": 2,
                "faculty": 1,
                "courses": 1,
                "attendance": 0,
                "average_score": 0,
                "pass_rate": 0,
                "total_published_results": 0,
                "status": "No data",
            }],
        )

        self.assertEqual(comparison_response.status_code, 200)
        self.assertEqual(
            comparison_response.json()["comparison"],
            [{
                "department": "RPT",
                "students": 2,
                "faculty": 1,
                "courses": 1,
                "attendance": 0,
                "average_score": 0,
                "pass_rate": 0,
                "total_published_results": 0,
                "status": "No data",
            }],
        )

    def test_attendance_and_empty_performance_summaries_are_available(self):
        performance = self.client.get(
            "/admin/reports/performance-trend/"
        ).json()["performance_trend"]
        attendance = self.client.get(
            "/admin/reports/attendance-status/"
        ).json()["attendance_status"]

        self.assertTrue(performance["available"])
        self.assertIn("loaded", performance["message"].lower())
        self.assertEqual(performance["data"]["total_published_results"], 0)
        self.assertEqual(performance["data"]["average_score"], 0)
        self.assertEqual(performance["data"]["pass_rate"], 0)
        self.assertEqual(performance["data"]["monthly_trend"], [])
        self.assertTrue(attendance["available"])
        self.assertIn("loaded", attendance["message"].lower())
        self.assertEqual(attendance["data"]["total_records"], 0)
        self.assertEqual(attendance["data"]["attendance_percentage"], 0)

        overview = self.client.get("/admin/reports/overview/").json()["reports"]
        self.assertTrue(overview["performance_trend"]["available"])
        self.assertEqual(overview["performance_trend"]["data"]["monthly_trend"], [])
        self.assertEqual(overview["average_score"], 0)
        self.assertEqual(overview["pass_rate"], 0)
        self.assertTrue(overview["attendance_status"]["available"])
        self.assertEqual(overview["attendance_status"]["data"]["total_records"], 0)
        self.assertEqual(overview["attendance_status"]["data"]["attendance_percentage"], 0)

    def test_department_summary_and_comparison_include_scoped_academic_metrics(self):
        other_department = Department.objects.create(
            name="Other Department",
            code="OTH",
        )
        empty_department = Department.objects.create(
            name="Empty Department",
            code="EMP",
        )

        # Existing RPT student + a second student in other dept (and one inactive in RPT already exists)
        Student.objects.create(
            name="Other Student",
            student_id="OTH-001",
            department=other_department.name,
            semester=1,
            status="active",
        )

        # Extra teacher in other department (approved+active counts; pending/inactive must not)
        other_teacher_user = User.objects.create_user(
            username="other-report-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=other_teacher_user,
            role="teacher",
            status="approved",
        )
        other_teacher = Teacher.objects.create(
            user=other_teacher_user,
            full_name="Other Report Teacher",
            email="other-report-teacher@example.com",
            phone="555-0101",
            gender="other",
            department=other_department.name,
            designation="Lecturer",
            qualification="MSc",
            experience=0,
            status="active",
        )
        pending_teacher_user = User.objects.create_user(
            username="pending-other-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=pending_teacher_user,
            role="teacher",
            status="pending",
        )
        Teacher.objects.create(
            user=pending_teacher_user,
            full_name="Pending Other Teacher",
            email="pending-other-teacher@example.com",
            phone="555-0102",
            gender="other",
            department=other_department.name,
            designation="Lecturer",
            qualification="MSc",
            experience=0,
            status="active",
        )

        rpt_course = Course.objects.get(course_code="RPT101")
        rpt_course2 = Course.objects.create(
            course_code="RPT102",
            title="Reporting Advanced",
            credits=3,
            semester=2,
            department=self.department,
            instructor_name="Report Teacher",
            instructor_email="report-teacher@example.com",
        )
        other_course = Course.objects.create(
            course_code="OTH101",
            title="Other Basics",
            credits=3,
            semester=1,
            department=other_department,
            instructor_name=other_teacher.full_name,
            instructor_email=other_teacher.email,
        )

        rpt_student = Student.objects.get(student_id="RPT-001")
        other_student = Student.objects.get(student_id="OTH-001")

        # Attendance: only belongs to department's own courses
        Attendance.objects.create(
            student=rpt_student,
            course=rpt_course,
            date=date(2026, 1, 1),
            status="present",
            marked_by=Teacher.objects.get(user=self.teacher_user),
        )
        Attendance.objects.create(
            student=rpt_student,
            course=rpt_course2,
            date=date(2026, 1, 2),
            status="absent",
            marked_by=Teacher.objects.get(user=self.teacher_user),
        )
        # This record is for other department and must not affect RPT
        Attendance.objects.create(
            student=other_student,
            course=other_course,
            date=date(2026, 1, 1),
            status="present",
            marked_by=other_teacher,
        )
        Attendance.objects.create(
            student=other_student,
            course=other_course,
            date=date(2026, 1, 2),
            status="present",
            marked_by=other_teacher,
        )

        rpt_teacher = Teacher.objects.get(user=self.teacher_user)
        # Published results for RPT: 80/100 (pass), 50/100 (pass threshold), total 130/200 => 65%, pass 100%
        Result.objects.create(
            student=rpt_student,
            course=rpt_course,
            exam_type="Mid",
            marks_obtained=Decimal("80.00"),
            total_marks=Decimal("100.00"),
            exam_date=date(2026, 1, 10),
            status="published",
            created_by=rpt_teacher,
        )
        Result.objects.create(
            student=rpt_student,
            course=rpt_course2,
            exam_type="Final",
            marks_obtained=Decimal("50.00"),
            total_marks=Decimal("100.00"),
            exam_date=date(2026, 2, 10),
            status="published",
            created_by=rpt_teacher,
        )
        # Draft/submitted in RPT must be excluded
        Result.objects.create(
            student=rpt_student,
            course=rpt_course,
            exam_type="Draft",
            marks_obtained=Decimal("0.00"),
            total_marks=Decimal("100.00"),
            exam_date=date(2026, 3, 10),
            status="draft",
            created_by=rpt_teacher,
        )
        Result.objects.create(
            student=rpt_student,
            course=rpt_course,
            exam_type="Submitted",
            marks_obtained=Decimal("0.00"),
            total_marks=Decimal("100.00"),
            exam_date=date(2026, 4, 10),
            status="submitted",
            created_by=rpt_teacher,
        )
        # Other department published result must not affect RPT; includes fail case (49%)
        Result.objects.create(
            student=other_student,
            course=other_course,
            exam_type="Mid",
            marks_obtained=Decimal("49.00"),
            total_marks=Decimal("100.00"),
            exam_date=date(2026, 1, 10),
            status="published",
            created_by=other_teacher,
        )
        Result.objects.create(
            student=other_student,
            course=other_course,
            exam_type="Final",
            marks_obtained=Decimal("100.00"),
            total_marks=Decimal("100.00"),
            exam_date=date(2026, 2, 10),
            status="published",
            created_by=other_teacher,
        )

        summary_response = self.client.get("/admin/reports/department-summary/")
        comparison_response = self.client.get("/admin/reports/department-comparison/")

        self.assertEqual(summary_response.status_code, 200)
        self.assertEqual(comparison_response.status_code, 200)

        summary = {
            row["department"]: row
            for row in summary_response.json()["summary"]
        }
        comparison = {
            row["department"]: row
            for row in comparison_response.json()["comparison"]
        }

        # Existing count definitions preserved (students count all in dept, faculty active+approved)
        self.assertEqual(summary["RPT"]["students"], 2)
        self.assertEqual(summary["RPT"]["faculty"], 1)
        self.assertEqual(summary["RPT"]["courses"], 2)
        self.assertEqual(summary["OTH"]["students"], 1)
        self.assertEqual(summary["OTH"]["faculty"], 1)
        self.assertEqual(summary["OTH"]["courses"], 1)

        # Attendance scoped to department courses only
        self.assertEqual(summary["RPT"]["attendance"], 50.0)
        self.assertEqual(summary["OTH"]["attendance"], 100.0)
        self.assertEqual(summary["EMP"]["attendance"], 0)

        # Published-only results; draft/submitted excluded; 50% pass threshold
        self.assertEqual(summary["RPT"]["average_score"], 65.0)
        self.assertEqual(summary["RPT"]["pass_rate"], 100.0)
        self.assertEqual(summary["RPT"]["total_published_results"], 2)
        self.assertEqual(summary["OTH"]["average_score"], 74.5)
        self.assertEqual(summary["OTH"]["pass_rate"], 50.0)
        self.assertEqual(summary["OTH"]["total_published_results"], 2)

        # No courses / no records department
        self.assertEqual(summary["EMP"]["students"], 0)
        self.assertEqual(summary["EMP"]["faculty"], 0)
        self.assertEqual(summary["EMP"]["courses"], 0)
        self.assertEqual(summary["EMP"]["average_score"], 0)
        self.assertEqual(summary["EMP"]["pass_rate"], 0)
        self.assertEqual(summary["EMP"]["total_published_results"], 0)
        self.assertEqual(summary["EMP"]["status"], "No data")

        # Comparison uses same definitions
        for code in ("RPT", "OTH", "EMP"):
            self.assertEqual(comparison[code]["students"], summary[code]["students"])
            self.assertEqual(comparison[code]["faculty"], summary[code]["faculty"])
            self.assertEqual(comparison[code]["courses"], summary[code]["courses"])
            self.assertEqual(comparison[code]["attendance"], summary[code]["attendance"])
            self.assertEqual(comparison[code]["average_score"], summary[code]["average_score"])
            self.assertEqual(comparison[code]["pass_rate"], summary[code]["pass_rate"])
            self.assertEqual(
                comparison[code]["total_published_results"],
                summary[code]["total_published_results"],
            )

    def test_report_endpoints_only_allow_get(self):
        for path in self.report_paths:
            with self.subTest(path=path):
                self.assertEqual(self.client.post(path).status_code, 405)


class NoticeApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="notice-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.admin,
            role="admin",
            status="approved",
        )
        self.client.login(username="notice-admin", password="test-password")
        self.notice = Notice.objects.create(
            title="Existing Notice",
            message="An existing notice message",
            created_by=self.admin,
        )

    def notice_payload(self, **overrides):
        payload = {
            "title": "New Notice",
            "message": "A message for the new notice",
        }
        payload.update(overrides)
        return payload

    def test_notice_endpoints_require_admin_role(self):
        endpoints = (
            ("get", "/admin/notices/"),
            ("get", "/admin/notices/search/"),
            ("get", f"/admin/notices/{self.notice.id}/"),
            ("post", "/admin/notices/create/"),
            ("put", f"/admin/notices/{self.notice.id}/update/"),
            ("delete", f"/admin/notices/{self.notice.id}/delete/"),
        )

        self.client.logout()
        for method, path in endpoints:
            with self.subTest(role="anonymous", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data=json.dumps(self.notice_payload()),
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 401)

        teacher = User.objects.create_user(
            username="notice-teacher",
            password="test-password",
        )
        UserProfile.objects.create(
            user=teacher,
            role="teacher",
            status="approved",
        )
        self.client.login(username="notice-teacher", password="test-password")
        for method, path in endpoints:
            with self.subTest(role="teacher", method=method, path=path):
                if method == "get":
                    response = self.client.get(path)
                else:
                    response = getattr(self.client, method)(
                        path,
                        data=json.dumps(self.notice_payload()),
                        content_type="application/json",
                    )
                self.assertEqual(response.status_code, 403)

    def test_list_details_create_update_and_search_responses_are_consistent(self):
        expected_fields = {
            "id",
            "title",
            "message",
            "created_by",
            "created_at",
            "updated_at",
        }

        list_response = self.client.get("/admin/notices/")
        detail_response = self.client.get(
            f"/admin/notices/{self.notice.id}/"
        )
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(detail_response.status_code, 200)
        listed_notice = list_response.json()["notices"][0]
        detailed_notice = detail_response.json()["notice"]
        self.assertEqual(set(listed_notice), expected_fields)
        self.assertEqual(detailed_notice, listed_notice)

        create_response = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload()),
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 201)
        created_notice = create_response.json()["notice"]
        self.assertEqual(set(created_notice), expected_fields)
        self.assertEqual(created_notice["created_by"], self.admin.username)

        update_response = self.client.put(
            f"/admin/notices/{created_notice['id']}/update/",
            data=json.dumps({"title": "Updated Notice"}),
            content_type="application/json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(
            set(update_response.json()["notice"]),
            expected_fields,
        )

        search_response = self.client.get(
            "/admin/notices/search/",
            {"search": "Updated Notice"},
        )
        self.assertEqual(search_response.status_code, 200)
        self.assertEqual(search_response.json()["total_notices"], 1)
        self.assertEqual(
            set(search_response.json()["notices"][0]),
            expected_fields,
        )

    def test_create_and_update_notice(self):
        create_response = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload(title="  New Notice  ")),
            content_type="application/json",
        )

        self.assertEqual(create_response.status_code, 201)
        created_notice = Notice.objects.get(title="New Notice")
        self.assertEqual(created_notice.created_by, self.admin)

        update_response = self.client.put(
            f"/admin/notices/{created_notice.id}/update/",
            data=json.dumps({
                "title": "Updated title",
                "message": "Updated message",
            }),
            content_type="application/json",
        )

        self.assertEqual(update_response.status_code, 200)
        created_notice.refresh_from_db()
        self.assertEqual(created_notice.title, "Updated title")
        self.assertEqual(created_notice.message, "Updated message")

    def test_search_matches_title_and_message_and_empty_search_lists_all(self):
        Notice.objects.create(
            title="Different title",
            message="Searchable phrase in the message",
            created_by=self.admin,
        )

        title_response = self.client.get(
            "/admin/notices/search/",
            {"search": "existing notice"},
        )
        message_response = self.client.get(
            "/admin/notices/search/",
            {"search": "searchable phrase"},
        )
        empty_search_response = self.client.get(
            "/admin/notices/search/",
            {"search": "   "},
        )

        self.assertEqual(title_response.status_code, 200)
        self.assertEqual(title_response.json()["total_notices"], 1)
        self.assertEqual(message_response.status_code, 200)
        self.assertEqual(message_response.json()["total_notices"], 1)
        self.assertEqual(empty_search_response.status_code, 200)
        self.assertEqual(empty_search_response.json()["total_notices"], 2)

    def test_create_rejects_malformed_non_object_and_missing_required_fields(self):
        for body in ("{", "[]", "null", "1", '"notice"'):
            with self.subTest(body=body):
                response = self.client.post(
                    "/admin/notices/create/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json())

        for field in ("title", "message"):
            for value in (None, ""):
                with self.subTest(field=field, value=value):
                    payload = self.notice_payload()
                    if value is None:
                        payload.pop(field)
                    else:
                        payload[field] = value
                    response = self.client.post(
                        "/admin/notices/create/",
                        data=json.dumps(payload),
                        content_type="application/json",
                    )
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json()["field"], field)

    def test_create_rejects_wrong_types_overlong_title_and_unsupported_fields(self):
        for field in ("title", "message"):
            for value in (1, True, [], {}, None):
                with self.subTest(field=field, value=value):
                    response = self.client.post(
                        "/admin/notices/create/",
                        data=json.dumps(self.notice_payload(**{field: value})),
                        content_type="application/json",
                    )
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json()["field"], field)

        overlong_title = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload(title="T" * 201)),
            content_type="application/json",
        )
        self.assertEqual(overlong_title.status_code, 400)
        self.assertEqual(overlong_title.json()["field"], "title")

        unsupported = self.client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload(category="Academic")),
            content_type="application/json",
        )
        self.assertEqual(unsupported.status_code, 400)
        self.assertEqual(unsupported.json()["field"], "category")

    def test_update_rejects_invalid_json_types_empty_and_unsupported_fields(self):
        for body in ("{", "[]", "null", "1", '"notice"'):
            with self.subTest(body=body):
                response = self.client.put(
                    f"/admin/notices/{self.notice.id}/update/",
                    data=body,
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

        for payload in ({}, {"title": ""}, {"message": "  "}):
            with self.subTest(payload=payload):
                response = self.client.put(
                    f"/admin/notices/{self.notice.id}/update/",
                    data=json.dumps(payload),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

        for field, value in (
            ("title", []),
            ("title", "T" * 201),
            ("message", False),
            ("category", "Academic"),
        ):
            with self.subTest(field=field, value=value):
                response = self.client.put(
                    f"/admin/notices/{self.notice.id}/update/",
                    data=json.dumps({field: value}),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["field"], field)

    def test_delete_notice(self):
        response = self.client.delete(
            f"/admin/notices/{self.notice.id}/delete/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["success"], True)
        self.assertFalse(Notice.objects.filter(id=self.notice.id).exists())

    def test_notice_writes_require_csrf_token(self):
        csrf_client = Client(enforce_csrf_checks=True)
        self.assertTrue(
            csrf_client.login(
                username="notice-admin",
                password="test-password",
            )
        )
        csrf_client.get("/admin/notices/")
        csrf_token = csrf_client.cookies["csrftoken"].value

        create_without_token = csrf_client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload()),
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        update_without_token = csrf_client.put(
            f"/admin/notices/{self.notice.id}/update/",
            data=json.dumps({"title": "Updated"}),
            content_type="application/json",
            HTTP_ORIGIN="http://localhost:5173",
        )
        delete_without_token = csrf_client.delete(
            f"/admin/notices/{self.notice.id}/delete/",
            HTTP_ORIGIN="http://localhost:5173",
        )

        self.assertEqual(create_without_token.status_code, 403)
        self.assertEqual(update_without_token.status_code, 403)
        self.assertEqual(delete_without_token.status_code, 403)

        create_with_token = csrf_client.post(
            "/admin/notices/create/",
            data=json.dumps(self.notice_payload()),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(create_with_token.status_code, 201)
