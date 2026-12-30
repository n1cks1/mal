"""Allow each watch entry to belong to multiple collections."""

import sqlalchemy as sa
from alembic import op

revision = "b31e28af4310"
down_revision = "a6c21ef8d4b0"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "watch_entry_collection",
        sa.Column("entry_id", sa.Integer, sa.ForeignKey("watch_entry.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("category_id", sa.Integer, sa.ForeignKey("watch_category.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_index("ix_watch_entry_collection_category_id", "watch_entry_collection", ["category_id"])
    op.execute("""
        INSERT INTO watch_entry_collection (entry_id, category_id)
        SELECT id, global_category_id FROM watch_entry WHERE global_category_id IS NOT NULL
    """)
    op.drop_column("watch_entry", "global_category_id")


def downgrade():
    if op.get_bind().scalar(sa.text("""
        SELECT EXISTS (SELECT 1 FROM watch_entry_collection GROUP BY entry_id HAVING count(*) > 1)
    """)):
        raise RuntimeError("Нельзя откатить миграцию без потери связей с подборками")
    op.add_column("watch_entry", sa.Column("global_category_id", sa.Integer))
    op.create_index("ix_watch_entry_global_category_id", "watch_entry", ["global_category_id"])
    op.create_foreign_key("fk_watch_entry_global_category", "watch_entry", "watch_category",
                          ["global_category_id"], ["id"], ondelete="SET NULL")
    op.execute("""
        UPDATE watch_entry SET global_category_id = link.category_id
        FROM watch_entry_collection AS link WHERE watch_entry.id = link.entry_id
    """)
    op.drop_table("watch_entry_collection")
