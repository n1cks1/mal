"""Store the current rewatch number."""

import sqlalchemy as sa
from alembic import op

revision = "d14f305db658"
down_revision = "b31e28af4310"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("watch_entry", sa.Column("rewatch_number", sa.Integer, nullable=True))


def downgrade():
    op.drop_column("watch_entry", "rewatch_number")
