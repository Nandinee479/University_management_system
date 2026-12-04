
import django.db.models.deletion
from django.db import migrations, models


def migrate_department_data(apps, schema_editor):
    Department = apps.get_model("accounts", "Department")
    Course = apps.get_model("accounts", "Course")
    db_alias = schema_editor.connection.alias

    for course in Course.objects.using(db_alias).all():
        old_department = (course.department or "").strip()
        if not old_department:
            continue
        department, created = Department.objects.using(db_alias).get_or_create(
            name=old_department,
            defaults={"code": old_department.upper()[:20]},
        )
        course.department_new = department
        course.save(update_fields=["department_new"])


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0009_department"),
    ]

    operations = [
        migrations.AddField(
            model_name="course",
            name="department_new",
            field=models.ForeignKey(
                to="accounts.department",
                on_delete=django.db.models.deletion.PROTECT,
                related_name="courses",
                null=True,
            ),
        ),
        migrations.RunPython(
            migrate_department_data,
            migrations.RunPython.noop,
        ),
        migrations.RemoveField(
            model_name="course",
            name="department",
        ),

        migrations.RenameField(
            model_name="course",
            old_name="department_new",
            new_name="department",
        ),

        migrations.AlterField(
            model_name="course",
            name="department",
            field=models.ForeignKey(
                to="accounts.department",
                on_delete=django.db.models.deletion.PROTECT,
                related_name="courses",
            ),
        ),
    ]
