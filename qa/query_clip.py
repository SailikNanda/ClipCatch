import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
conn = sqlite3.connect(Path(__file__).resolve().parents[1] / "data" / "clipcatch.db")
conn.row_factory = sqlite3.Row
pattern = sys.argv[1] if len(sys.argv) > 1 else "%"
rows = conn.execute(
    """
    SELECT id, content_type, title, title_source, category, is_secret, secret_type,
           source_app, copy_count, char_count, media_path, thumb_path,
           substr(text_content, 1, 120) AS text_preview
    FROM clips
    WHERE COALESCE(text_content, '') LIKE ? OR title LIKE ?
    ORDER BY id DESC LIMIT 6
    """,
    (pattern, pattern),
).fetchall()
for row in rows:
    print(dict(row))
    events = conn.execute(
        "SELECT copied_at FROM copy_events WHERE clip_id = ? ORDER BY copied_at",
        (row["id"],),
    ).fetchall()
    print("  events:", len(events), [e[0] for e in events])
