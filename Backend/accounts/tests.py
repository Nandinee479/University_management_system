import json
from datetime import time

from django.contrib.auth.models import User
from django.test import Client, TestCase

from .models import (
    Attendance,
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

        response = self.client.get("/student/", {"search": "S-100"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["student_id"], "S-100")
        self.assertEqual(response.json()[0]["email"], "nadia@example.com")
        self.assertEqual(response.json()[0]["phone"], "555-0123")
        self.assertEqual(response.json()[0]["gender"], "female")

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
        response = self.client.delete("/admin/teachers/teacher/delete/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])
        self.assertFalse(User.objects.filter(username="teacher").exists())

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

        payload["records"][0]["status"] = "invalid"
        invalid = self.client.post(
            "/teacher/attendance/mark/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(invalid.status_code, 400)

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

    def test_dashboard_returns_count_contract_and_unavailable_metrics(self):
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
                    "average_score": None,
                    "pass_rate": None,
                },
            },
        )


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
        self.assertIsNone(body["reports"]["performance_trend"])
        self.assertIsNone(body["reports"]["attendance_status"])
        self.assertIsNone(body["reports"]["average_score"])
        self.assertIsNone(body["reports"]["pass_rate"])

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
                "attendance": None,
                "average_score": None,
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
            }],
        )

    def test_attendance_and_performance_are_explicitly_unavailable(self):
        performance = self.client.get(
            "/admin/reports/performance-trend/"
        ).json()["performance_trend"]
        attendance = self.client.get(
            "/admin/reports/attendance-status/"
        ).json()["attendance_status"]

        self.assertFalse(performance["available"])
        self.assertIn("not available", performance["message"].lower())
        self.assertIsNone(performance["data"])
        self.assertFalse(attendance["available"])
        self.assertIn("not available", attendance["message"].lower())
        self.assertIsNone(attendance["data"])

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
