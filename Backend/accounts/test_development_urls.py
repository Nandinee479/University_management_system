from importlib import reload

from django.conf import settings
from django.test import SimpleTestCase, override_settings
from django.urls import Resolver404, clear_url_caches, resolve, reverse

from . import urls as accounts_urls


MANUAL_TEST_PATHS = (
    "test-create/",
    "test-delete/",
    "test-register/",
    "test-login/",
    "test-update/",
    "test-approve-teacher/",
    "test-reject-teacher/",
    "test-update-teacher/",
    "test-delete-teacher/",
    "test-create-department/",
    "test-all-departments/",
    "test-department-details/",
    "test-update-department/",
    "test-delete-department/",
    "test-search-departments/",
    "test-create-course/",
    "test-update-course/",
    "test-delete-course/",
    "test-search-courses/",
    "test-create-notice/",
    "test-all-notices/",
    "test-notice-details/",
    "test-update-notice/",
    "test-delete-notice/",
    "test-search-notices/",
    "test-admin-dashboard/",
    "test-department-summary/",
    "test-teacher-records/",
    "test-performance-trend/",
    "test-attendance-status/",
    "test-reports-overview/",
    "test-department-comparison/",
)


class DevelopmentUrlTests(SimpleTestCase):
    def test_manual_test_routes_are_unavailable_regardless_of_debug(self):
        try:
            for debug in (True, False):
                with self.subTest(debug=debug), override_settings(DEBUG=debug):
                    reload(accounts_urls)
                    clear_url_caches()

                    for route in MANUAL_TEST_PATHS:
                        with self.subTest(route=route):
                            with self.assertRaises(Resolver404):
                                resolve(f"/{route}")
        finally:
            with override_settings(DEBUG=settings.DEBUG):
                reload(accounts_urls)
                clear_url_caches()

    def test_normal_application_routes_remain_available(self):
        route_names = (
            "login_user",
            "register_user",
            "student_me",
            "pending_teachers",
            "teacher_assignments",
            "student_assignments",
        )

        for route_name in route_names:
            with self.subTest(route_name=route_name):
                route = reverse(route_name)
                self.assertEqual(resolve(route).url_name, route_name)

        self.assertFalse(
            any(str(pattern.pattern).startswith("test-") for pattern in accounts_urls.urlpatterns)
        )
