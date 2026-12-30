"""Add favorite list to users."""

import sqlalchemy as sa
from alembic import op

revision = "a6c21ef8d4b0"
down_revision = "ffe541990c47"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("favorite_list", sa.String(16), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "favorite_list")
