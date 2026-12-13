"""Un teléfono en reposo debe recibir el aviso al despertar, no perderlo."""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from backend.services import push_notifications


def test_the_notice_waits_for_a_sleeping_phone():
    db = MagicMock()
    db.query.return_value.all.return_value = [SimpleNamespace(endpoint="https://x", p256dh="p", auth="a")]

    with patch.object(push_notifications.settings, "VAPID_PUBLIC_KEY", "k"), \
         patch.object(push_notifications.settings, "VAPID_PRIVATE_KEY", "k"), \
         patch("py_vapid.Vapid.from_string", return_value=object()), \
         patch("pywebpush.webpush") as send:
        push_notifications.notify_admins(db, title="t", body="b")

    options = send.call_args.kwargs
    assert options["ttl"] >= 60 * 60
    assert options["headers"]["Urgency"] == "high"
