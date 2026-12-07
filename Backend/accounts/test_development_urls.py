from importlib import reload

from django.conf import settings
from django.test import SimpleTestCase, override_settings
from django.urls import clear_url_caches

from . import urls as accounts_urls


class DevelopmentUrlTests(SimpleTestCase):
    def test_test_routes_are_available_only_when_debug_is_enabled(self):
        try:
            with override_settings(DEBUG=True):
                reload(accounts_urls)
                clear_url_caches()
                debug_patterns = list(accounts_urls.urlpatterns)

            with override_settings(DEBUG=False):
                reload(accounts_urls)
                clear_url_caches()
                production_patterns = list(accounts_urls.urlpatterns)
        finally:
            with override_settings(DEBUG=settings.DEBUG):
                reload(accounts_urls)
                clear_url_caches()

        debug_test_patterns = [
            pattern for pattern in debug_patterns
            if str(pattern.pattern).startswith("test-")
        ]
        production_test_patterns = [
            pattern for pattern in production_patterns
            if str(pattern.pattern).startswith("test-")
        ]

        self.assertEqual(len(debug_test_patterns), 32)
        self.assertEqual(len(production_test_patterns), 0)
        self.assertTrue(
            any(str(pattern.pattern) == "student/" for pattern in production_patterns)
        )
