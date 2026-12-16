"""Focused CSRF enforcement tests for session-authenticated unsafe endpoints.

Run only with the isolated SQLite settings:

    python manage.py test accounts.test_csrf_enforcement \
        --settings=University_project.test_settings
"""

import json

from django.conf import settings
from django.contrib.auth.models import User
from django.test import Client, TestCase

from . import urls as accounts_urls
from .models import Department, Student, UserProfile

PASSWORD = "test-password"
ORIGIN = "http://localhost:5173"  # listed in CSRF_TRUSTED_ORIGINS

# Unsafe, admin-only endpoints. Identifiers are deliberately non-existent so a
# request that gets past CSRF can never modify real data (it ends in 400/404).
ADMIN_UNSAFE_ENDPOINTS = [
    ("POST", "/student/create/"),
    ("PUT", "/student/S-NONE/update/"),
    ("DELETE", "/student/S-NONE/delete/"),
    ("POST", "/admin/approve-student/nobody/"),
    ("POST", "/admin/reject-student/nobody/"),
    ("POST", "/admin/approve-teacher/nobody/"),
    ("POST", "/admin/reject-teacher/nobody/"),
    ("POST", "/admin/teachers/create/"),
    ("PUT", "/admin/teachers/nobody/update/"),
    ("DELETE", "/admin/teachers/nobody/delete/"),
    ("POST", "/admin/departments/create/"),
    ("PUT", "/admin/departments/999999/update/"),
    ("DELETE", "/admin/departments/999999/delete/"),
    ("POST", "/admin/courses/create/"),
    ("PUT", "/admin/courses/999999/update/"),
    ("DELETE", "/admin/courses/999999/delete/"),
    ("POST", "/admin/notices/create/"),
    ("PUT", "/admin/notices/999999/update/"),
    ("DELETE", "/admin/notices/999999/delete/"),
    ("POST", "/admin/schedules/create/"),
    ("PUT", "/admin/schedules/999999/update/"),
    ("DELETE", "/admin/schedules/999999/delete/"),
    ("POST", "/admin/exams/create/"),
    ("PUT", "/admin/exams/999999/update/"),
    ("POST", "/admin/exams/999999/publish/"),
    ("POST", "/admin/exams/999999/cancel/"),
    ("POST", "/admin/results/999999/publish/"),
    ("POST", "/admin/results/999999/reject/"),
]

TEACHER_UNSAFE_ENDPOINTS = [
    ("POST", "/teacher/attendance/mark/"),
    ("POST", "/teacher/results/create/"),
    ("PUT", "/teacher/results/999999/update/"),
    ("DELETE", "/teacher/results/999999/delete/"),
    ("POST", "/teacher/results/999999/submit/"),
    ("POST", "/teacher/password/change/"),
]


def is_csrf_failure(response):
    """Django's CSRF rejection is an HTML 403; permission errors are JSON."""
    return response.status_code == 403 and b"CSRF" in response.content


class CsrfConfigurationTests(TestCase):
    def test_csrf_middleware_is_enabled(self):
        self.assertIn(
            "django.middleware.csrf.CsrfViewMiddleware", settings.MIDDLEWARE
        )

    def test_no_accounts_route_is_csrf_exempt(self):
        checked = 0
        for pattern in accounts_urls.urlpatterns:
            callback = getattr(pattern, "callback", None)
            if callback is None:
                continue
            checked += 1
            self.assertFalse(
                getattr(callback, "csrf_exempt", False),
                f"{pattern.name or pattern.pattern} is CSRF exempt",
            )
        self.assertGreater(checked, 0)


class CsrfEnforcementTests(TestCase):
    def setUp(self):
        self.admin = self.make_user("csrf-admin", "admin")
        self.teacher = self.make_user("csrf-teacher", "teacher")
        self.student = self.make_user("csrf-student", "student")

    def make_user(self, username, role, status="approved"):
        user = User.objects.create_user(username=username, password=PASSWORD)
        UserProfile.objects.create(user=user, role=role, status=status)
        return user

    def make_client(self, username=None):
        """Return (client, token). Client enforces CSRF like a browser."""
        client = Client(enforce_csrf_checks=True, raise_request_exception=False)
        client.get("/login/")  # primes the csrftoken cookie (ensure_csrf_cookie)
        if username:
            self.assertTrue(client.login(username=username, password=PASSWORD))
        return client, client.cookies["csrftoken"].value

    def send(self, client, method, url, token=None, payload=None):
        extra = {"HTTP_ORIGIN": ORIGIN}
        if token is not None:
            extra["HTTP_X_CSRFTOKEN"] = token
        return getattr(client, method.lower())(
            url,
            data=json.dumps(payload if payload is not None else {}),
            content_type="application/json",
            **extra,
        )

    # --- rejection / acceptance of the token itself -----------------------

    def test_admin_unsafe_requests_rejected_without_valid_token(self):
        client, _ = self.make_client("csrf-admin")
        for method, url in ADMIN_UNSAFE_ENDPOINTS:
            for label, token in (("missing", None), ("invalid", "not-a-token")):
                with self.subTest(method=method, url=url, token=label):
                    response = self.send(client, method, url, token=token)
                    self.assertTrue(is_csrf_failure(response))

    def test_admin_unsafe_requests_pass_csrf_with_valid_token(self):
        client, token = self.make_client("csrf-admin")
        for method, url in ADMIN_UNSAFE_ENDPOINTS:
            with self.subTest(method=method, url=url):
                response = self.send(client, method, url, token=token)
                self.assertFalse(is_csrf_failure(response))

    def test_teacher_unsafe_requests_require_valid_token(self):
        client, token = self.make_client("csrf-teacher")
        for method, url in TEACHER_UNSAFE_ENDPOINTS:
            with self.subTest(method=method, url=url):
                missing = self.send(client, method, url)
                valid = self.send(client, method, url, token=token)
                self.assertTrue(is_csrf_failure(missing))
                self.assertFalse(is_csrf_failure(valid))

    # --- legitimate requests still work, with unchanged response shapes ----

    def test_department_create_and_delete_work_with_valid_token(self):
        client, token = self.make_client("csrf-admin")
        payload = {"name": "Physics", "code": "phy"}

        rejected = self.send(client, "POST", "/admin/departments/create/", payload=payload)
        self.assertTrue(is_csrf_failure(rejected))
        self.assertFalse(Department.objects.filter(name="Physics").exists())

        created = self.send(
            client, "POST", "/admin/departments/create/", token=token, payload=payload
        )
        self.assertEqual(created.status_code, 201)
        body = created.json()
        self.assertEqual(
            set(body), {"success", "message", "department"}
        )
        self.assertEqual(
            set(body["department"]),
            {"id", "name", "code", "description", "head_of_department", "status"},
        )
        self.assertEqual(body["department"]["code"], "PHY")
        department_id = body["department"]["id"]

        url = f"/admin/departments/{department_id}/delete/"
        rejected = self.send(client, "DELETE", url)
        self.assertTrue(is_csrf_failure(rejected))
        self.assertTrue(Department.objects.filter(id=department_id).exists())

        deleted = self.send(client, "DELETE", url, token=token)
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(
            deleted.json(),
            {"success": True, "message": "Department deleted successfully"},
        )
        self.assertFalse(Department.objects.filter(id=department_id).exists())

    def test_student_approval_requires_token_and_keeps_response_shape(self):
        pending_user = User.objects.create_user(username="pending-s", password=PASSWORD)
        record = Student.objects.create(
            name="Pending", student_id="S-PEND", department="CSE", semester=1
        )
        profile = UserProfile.objects.create(
            user=pending_user, role="student", status="pending", student=record
        )
        client, token = self.make_client("csrf-admin")
        url = "/admin/approve-student/pending-s/"

        rejected = self.send(client, "POST", url)
        self.assertTrue(is_csrf_failure(rejected))
        profile.refresh_from_db()
        self.assertEqual(profile.status, "pending")

        approved = self.send(client, "POST", url, token=token)
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(
            approved.json(),
            {"success": True, "message": "Student approved successfully"},
        )
        profile.refresh_from_db()
        self.assertEqual(profile.status, "approved")

    # --- role-based permissions are unchanged by a valid token -------------

    def test_valid_token_does_not_bypass_role_permissions(self):
        for username in ("csrf-teacher", "csrf-student"):
            client, token = self.make_client(username)
            with self.subTest(user=username):
                response = self.send(
                    client, "POST", "/admin/departments/create/",
                    token=token, payload={"name": "Nope", "code": "NO"},
                )
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json(), {"error": "Permission denied"})
        self.assertFalse(Department.objects.filter(name="Nope").exists())

        student_client, token = self.make_client("csrf-student")
        response = self.send(
            student_client, "POST", "/teacher/attendance/mark/", token=token
        )
        self.assertEqual(response.status_code, 403)
        self.assertFalse(is_csrf_failure(response))

    def test_valid_token_does_not_bypass_authentication(self):
        client, token = self.make_client()  # anonymous
        response = self.send(
            client, "POST", "/admin/departments/create/",
            token=token, payload={"name": "Anon", "code": "AN"},
        )
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), {"error": "Please login first"})
        self.assertFalse(Department.objects.filter(name="Anon").exists())

    # --- login / logout ----------------------------------------------------

    def test_login_then_logout_with_rotated_token(self):
        client, token = self.make_client()
        credentials = {"username": "csrf-admin", "password": PASSWORD}

        self.assertTrue(
            is_csrf_failure(self.send(client, "POST", "/login/", payload=credentials))
        )

        login = self.send(client, "POST", "/login/", token=token, payload=credentials)
        self.assertEqual(login.status_code, 200)
        self.assertEqual(
            login.json(),
            {"message": "Login successful", "username": "csrf-admin", "role": "admin"},
        )

        # Django rotates the CSRF token on login; the client must re-read it.
        fresh_token = client.cookies["csrftoken"].value
        self.assertTrue(
            is_csrf_failure(self.send(client, "POST", "/logout/"))
        )
        logout = self.send(client, "POST", "/logout/", token=fresh_token)
        self.assertEqual(logout.status_code, 200)
        self.assertEqual(
            logout.json(), {"success": True, "message": "Logout successful"}
        )
        after = self.send(
            client, "POST", "/admin/departments/create/",
            token=client.cookies["csrftoken"].value,
            payload={"name": "AfterLogout", "code": "AL"},
        )
        self.assertEqual(after.status_code, 401)
