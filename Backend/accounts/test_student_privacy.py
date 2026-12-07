from django.contrib.auth.models import User
from django.test import TestCase

from .models import Course, Department, Enrollment, Student, Teacher, UserProfile


class StudentPrivacyTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="Computing", code="CSE")
        self.authorized_student = Student.objects.create(
            name="Enrolled Student", student_id="S-201", department="CSE",
        )
        self.other_student = Student.objects.create(
            name="Other Student", student_id="S-202", department="CSE",
        )

        self.admin_user = User.objects.create_user("privacy-admin", password="pw")
        UserProfile.objects.create(user=self.admin_user, role="admin")

        self.teacher_user = User.objects.create_user("privacy-teacher", password="pw")
        UserProfile.objects.create(user=self.teacher_user, role="teacher")
        self.teacher = Teacher.objects.create(
            user=self.teacher_user,
            full_name="Course Teacher",
            email="teacher@example.com",
            phone="555-0201",
            gender="other",
            department="CSE",
            designation="Lecturer",
            qualification="MSc",
        )
        course = Course.objects.create(
            course_code="CSE201",
            title="Data Structures",
            credits=3,
            semester=2,
            department=self.department,
            instructor_name=self.teacher.full_name,
            assigned_teacher=self.teacher,
        )
        Enrollment.objects.create(student=self.authorized_student, course=course)

        self.student_user = User.objects.create_user("privacy-student", password="pw")
        UserProfile.objects.create(
            user=self.student_user,
            role="student",
            status="approved",
            student=self.authorized_student,
        )

    def test_admin_can_list_and_view_student_details(self):
        self.client.force_login(self.admin_user)

        listing = self.client.get("/student/")
        detail = self.client.get(f"/student/{self.other_student.student_id}/")

        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.json()), 2)
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["student_id"], self.other_student.student_id)

    def test_superuser_can_list_and_view_student_details(self):
        superuser = User.objects.create_superuser(
            "privacy-superuser", email="root@example.com", password="pw",
        )
        self.client.force_login(superuser)

        listing = self.client.get("/student/")
        detail = self.client.get(f"/student/{self.other_student.student_id}/")

        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.json()), 2)
        self.assertEqual(detail.status_code, 200)

    def test_teacher_can_only_list_and_view_enrolled_students_in_assigned_courses(self):
        self.client.force_login(self.teacher_user)

        listing = self.client.get("/student/")
        detail = self.client.get(f"/student/{self.authorized_student.student_id}/")

        self.assertEqual(listing.status_code, 200)
        self.assertEqual([row["student_id"] for row in listing.json()], [self.authorized_student.student_id])
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["student_id"], self.authorized_student.student_id)

    def test_teacher_cannot_view_student_without_assigned_course_enrollment(self):
        self.client.force_login(self.teacher_user)

        response = self.client.get(f"/student/{self.other_student.student_id}/")

        self.assertEqual(response.status_code, 403)

    def test_student_cannot_access_admin_list_or_another_students_details(self):
        self.client.force_login(self.student_user)

        listing = self.client.get("/student/")
        own_detail = self.client.get(f"/student/{self.authorized_student.student_id}/")
        detail = self.client.get(f"/student/{self.other_student.student_id}/")

        self.assertEqual(listing.status_code, 403)
        self.assertEqual(own_detail.status_code, 200)
        self.assertEqual(detail.status_code, 403)

    def test_unauthenticated_user_cannot_access_list_or_details(self):
        listing = self.client.get("/student/")
        detail = self.client.get(f"/student/{self.authorized_student.student_id}/")

        self.assertEqual(listing.status_code, 401)
        self.assertEqual(detail.status_code, 401)
