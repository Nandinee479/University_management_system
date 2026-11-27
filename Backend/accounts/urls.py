from django.urls import path
from . import views


urlpatterns = [
    path('', views.hello, name='hello'),
    path('student/', views.student_info, name='student_info'),
    path('student/create/', views.create_student, name='create_student'),
    path('student/<str:student_id>/', views.student_detail, name='student_detail'),
    path('test-create/', views.test_create_student, name='test_create_student'),
    path('student/<str:student_id>/update/', views.update_student, name='update_student'),
    path('test-delete/', views.test_delete_student, name='test_delete_student'),
    path('student/<str:student_id>/delete/', views.delete_student, name='delete_student'),
    path('student/<str:student_id>/courses/', views.student_courses, name='student_courses'),
    path("register/", views.register_user, name="register_user"),
    path("test-register/", views.test_register, name="test_register"),
    path("login/", views.login_user, name="login_user"),
    path("test-login/", views.test_login, name="test_login"),
    path('test-update/', views.test_update_student, name='test_update_student'),
    path("admin/pending-teachers/", views.pending_teachers, name="pending_teachers"),
    path("admin/approve-teacher/<str:username>/", views.approve_teacher, name="approve_teacher"),
    path("test-approve-teacher/", views.test_approve_teacher, name="test_approve_teacher"),
    path("admin/reject-teacher/<str:username>/", views.reject_teacher, name="reject_teacher"),
    path("test-reject-teacher/", views.test_reject_teacher, name="test_reject_teacher"),
]