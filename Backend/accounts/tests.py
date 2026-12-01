import json

from django.contrib.auth.models import User
from django.test import TestCase

from .models import Course, Department, Student, Teacher, UserProfile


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
        )

        response = self.client.get(f"/student/{student.student_id}/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["student_id"], student.student_id)

    def test_create_and_filter_student(self):
        response = self.client.post(
            "/student/create/",
            data=json.dumps({
                "name": "Nadia",
                "student_id": "S-100",
                "department": "CSE",
                "semester": 3,
                "status": "active",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)

        response = self.client.get("/student/", {"search": "S-100"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["student_id"], "S-100")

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
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)

        student.refresh_from_db()
        self.assertEqual(student.name, "New Name")
        self.assertEqual(student.semester, 2)
        self.assertEqual(student.status, "inactive")

        response = self.client.delete(f"/student/{student.student_id}/delete/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Student.objects.filter(student_id="S-102").exists())


class RegistrationApiTests(TestCase):
    def test_register_student_by_student_id(self):
        Student.objects.create(
            name="Student",
            student_id="S-200",
            department="CSE",
        )

        response = self.client.post(
            "/register/",
            data=json.dumps({
                "username": "student-user",
                "password": "test-password",
                "role": "student",
                "student_id": "S-200",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(User.objects.filter(username="student-user").exists())

    def test_register_teacher_creates_teacher_profile(self):
        response = self.client.post(
            "/register/",
            data=json.dumps({
                "username": "teacher-user",
                "password": "test-password",
                "role": "teacher",
                "email": "teacher@example.com",
                "full_name": "Test Teacher",
                "phone": "123456789",
                "gender": "other",
                "employee_id": "T-100",
                "department": "CSE",
                "designation": "Lecturer",
                "qualification": "MSc",
                "experience": 3,
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(
            Teacher.objects.filter(
                user__username="teacher-user",
                employee_id="T-100",
            ).exists()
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

    def test_create_department_rejects_non_string_fields(self):
        fields = ("name", "code", "description", "head_of_department")
        invalid_values = (1, True, [], {}, None)

        for field in fields:
            for value in invalid_values:
                with self.subTest(field=field, value=value):
                    response = self.client.post(
                        "/admin/departments/create/",
                        data=json.dumps({field: value}),
                        content_type="application/json",
                    )

                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(
                        response.json(),
                        {"error": f"{field} must be a string"},
                    )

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
