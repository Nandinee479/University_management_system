
import django.db.models.deletion
from django.db import migrations, models


def migrate_department_data(apps, schema_editor):
    Department = apps.get_model("accounts", "Department")
    db_alias = schema_editor.connection.alias

    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, department_id FROM accounts_course"
        )
        courses = cursor.fetchall()

        for course_id, old_department in courses:
            old_department = (old_department or "").strip()

            if not old_department:
                continue

            department, created = Department.objects.using(
                db_alias
            ).get_or_create(
                name=old_department,
                defaults={
                    "code": old_department.upper()[:20]
                }
            )

            cursor.execute(
                """
                UPDATE accounts_course
                SET department_new_id = %s
                WHERE id = %s
                """,
                [department.pk, course_id]
            )


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0009_department"),
    ]

    operations = [
        migrations.RunPython(
            migrate_department_data,
            migrations.RunPython.noop
        ),

        migrations.SeparateDatabaseAndState(
            database_operations=[
    migrations.RunSQL(
        "ALTER TABLE accounts_course DROP COLUMN department_id",
        reverse_sql=migrations.RunSQL.noop,
    ),
],
            state_operations=[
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
                migrations.RemoveField(
                    model_name="course",
                    name="department",
                ),
            ],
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
