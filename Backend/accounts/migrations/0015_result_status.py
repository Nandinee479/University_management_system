from django.db import migrations, models


def publish_existing_results(apps, schema_editor):
    Result = apps.get_model("accounts", "Result")
    Result.objects.using(schema_editor.connection.alias).all().update(
        status="published"
    )


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0014_student_academic_year_student_date_of_birth"),
    ]

    operations = [
        migrations.AddField(
            model_name="result",
            name="status",
            field=models.CharField(
                choices=[
                    ("draft", "Draft"),
                    ("submitted", "Submitted"),
                    ("published", "Published"),
                ],
                default="draft",
                max_length=10,
            ),
        ),
        migrations.RunPython(
            publish_existing_results,
            migrations.RunPython.noop,
        ),
    ]
