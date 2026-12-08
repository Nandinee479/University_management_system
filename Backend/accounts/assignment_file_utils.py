from pathlib import Path

from django.conf import settings
from django.core.exceptions import SuspiciousFileOperation
from django.http import FileResponse, JsonResponse


def assignment_file_download_response(file_field):
    if not file_field:
        return JsonResponse({"error": "Submission file not found"}, status=404)

    try:
        media_root = Path(settings.MEDIA_ROOT).resolve()
        file_path = Path(file_field.path).resolve(strict=True)
        file_path.relative_to(media_root)
        file_handle = file_path.open("rb")
    except (OSError, ValueError, NotImplementedError, SuspiciousFileOperation):
        return JsonResponse({"error": "Submission file not found"}, status=404)

    return FileResponse(
        file_handle,
        as_attachment=True,
        filename=file_path.name,
        content_type="application/octet-stream",
    )
