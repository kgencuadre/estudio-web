import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend.config import settings
from backend.services import password

NEW = "una clave nueva #1"


class ChangePasswordTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.env = Path(folder.name) / ".env"
        self.env.write_text('STUDIO_NAME="x"\nADMIN_PASSWORD=vieja-clave-123\n', encoding="utf-8")
        for patcher in (
            patch.object(password, "ENV_FILE", self.env),
            patch.object(settings, "ADMIN_PASSWORD", "vieja-clave-123"),
            patch.dict(os.environ),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        os.environ.pop("ADMIN_PASSWORD", None)

    def test_saves_new_password_privately_and_keeps_other_lines(self):
        password.change_password(NEW)
        self.assertEqual(self.env.read_text(encoding="utf-8"), f'STUDIO_NAME="x"\nADMIN_PASSWORD="{NEW}"\n')
        self.assertEqual(settings.ADMIN_PASSWORD, NEW)
        self.assertEqual(stat.S_IMODE(self.env.stat().st_mode), 0o600)

    def test_adds_the_line_when_missing(self):
        self.env.write_text("STUDIO_NAME=x", encoding="utf-8")
        password.change_password(NEW)
        self.assertEqual(self.env.read_text(encoding="utf-8"), f'STUDIO_NAME=x\nADMIN_PASSWORD="{NEW}"\n')

    def test_rejects_weak_or_unsafe_values(self):
        for value in ("corta", "con$simbolo-largo", 'con"comillas-larga', "dos\nlineas-largas", " " * 12):
            with self.subTest(value=value), self.assertRaises(password.PasswordError):
                password.change_password(value)
        self.assertEqual(settings.ADMIN_PASSWORD, "vieja-clave-123")

    def test_refuses_when_the_system_environment_wins(self):
        os.environ["ADMIN_PASSWORD"] = "del-sistema-123"
        with self.assertRaises(password.PasswordError):
            password.change_password(NEW)
