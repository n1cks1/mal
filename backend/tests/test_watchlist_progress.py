import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.catalog.models import AnimeBase
from app.watchlist import service
from app.watchlist.models import WatchCategory, WatchEntryBase
from app.watchlist.schemas import EntryCreate, EntryUpdate, WatchStatus


class ProgressTests(unittest.TestCase):
    def setUp(self):
        self.anime = AnimeBase(
            source="shikimori", external_id="10", airing_status="released",
            episodes_total=12, episodes_released=12,
        )
        self.entry = WatchEntryBase(
            id=1, user_id=1, anime=self.anime, status=WatchStatus.planned, episodes_watched=0,
        )
        self.session = Mock(spec=Session)
        lookup = patch.object(service, "_entry", return_value=self.entry)
        lookup.start()
        self.addCleanup(lookup.stop)

    def update(self, **fields):
        return service.update_entry(self.session, 1, 1, EntryUpdate(**fields))

    def test_creation_and_update_share_automatic_statuses(self):
        for count, expected in [(0, "planned"), (1, "watching"), (12, "completed")]:
            with self.subTest(count=count):
                payload = EntryCreate(anime_url="10", episodes_watched=count)
                status, watched, _ = service._resolve_progress(self.anime, payload)
                self.assertEqual((status, watched), (expected, count))
                self.update(episodes_watched=count)
                self.assertEqual((self.entry.status, self.entry.episodes_watched), (expected, count))

    def test_correction_keeps_watching_category_even_at_zero(self):
        self.update(episodes_watched=6)
        self.entry.category_id = 42
        for count in (5, 0):
            self.update(episodes_watched=count)
            self.assertEqual((self.entry.status, self.entry.category_id), ("watching", 42))

    def test_correction_after_completion_accepts_destination_category(self):
        self.update(episodes_watched=12)
        self.entry.category_id = 43
        category = WatchCategory(id=42, status="watching", user_id=1)
        with patch.object(service, "_category", return_value=category):
            self.update(episodes_watched=11, category_id=42)
        self.assertEqual((self.entry.status, self.entry.episodes_watched), ("watching", 11))
        self.assertEqual(self.entry.category_id, 42)

    def test_ongoing_with_all_known_episodes_stays_watching(self):
        self.anime.airing_status = "ongoing"
        self.anime.episodes_total = self.anime.episodes_released = 6
        self.update(episodes_watched=6)
        self.assertEqual(self.entry.status, "watching")
        self.update(episodes_watched=4)
        self.update(status="completed")
        self.assertEqual((self.entry.status, self.entry.episodes_watched), ("completed", 4))
        self.anime.episodes_released = self.anime.episodes_total = 7
        self.update(category_id=None)
        self.assertEqual((self.entry.status, self.entry.episodes_watched), ("completed", 4))

    def test_manual_completion_with_partial_ongoing_progress_on_creation(self):
        self.anime.airing_status = "ongoing"
        self.anime.episodes_released = 6
        payload = EntryCreate(anime_url="10", status="completed", episodes_watched=4)
        self.assertEqual(service._resolve_progress(self.anime, payload), ("completed", 4, None))

    def test_repeat_is_counted_once_on_explicit_completion(self):
        self.update(status="completed")
        self.update(status="rewatching")
        self.assertEqual((self.entry.episodes_watched, self.entry.rewatch_number), (0, 0))
        self.update(episodes_watched=12)
        self.assertEqual((self.entry.status, self.entry.rewatch_number), ("rewatching", 0))
        self.update(status="completed")
        self.update(status="completed")
        self.assertEqual(self.entry.rewatch_number, 1)
        self.update(status="rewatching", episodes_watched=3)
        self.assertEqual((self.entry.episodes_watched, self.entry.rewatch_number), (3, 1))
        self.update(status="completed")
        self.assertEqual(self.entry.rewatch_number, 2)

    def test_edited_collection_keeps_progress_status_and_repeats(self):
        self.update(status="rewatching", episodes_watched=2, rewatch_number=1)
        collection = WatchCategory(id=5, user_id=1, status=None)
        with patch.object(service, "_category", return_value=collection):
            self.update(global_category_ids=[5])
        self.assertEqual(self.entry.global_category_ids, [5])
        self.assertEqual((self.entry.status, self.entry.episodes_watched, self.entry.rewatch_number),
                         ("rewatching", 2, 1))

    def test_category_from_previous_status_is_rejected(self):
        self.update(episodes_watched=11)
        category = WatchCategory(id=42, status="watching", user_id=1)
        with patch.object(service, "_category", return_value=category):
            with self.assertRaises(HTTPException) as error:
                self.update(episodes_watched=12, category_id=42)
        self.assertEqual(error.exception.status_code, 422)
        self.assertEqual((self.entry.status, self.entry.episodes_watched), ("watching", 11))

    def test_known_progress_never_requires_an_external_lookup(self):
        self.anime.airing_status = "ongoing"
        self.anime.episodes_released = 6
        with patch.object(service.refresh, "check_episode", side_effect=HTTPException(504)) as check:
            self.update(episodes_watched=2)
            check.assert_not_called()
            with self.assertRaises(HTTPException) as error:
                self.update(episodes_watched=7)
            self.assertEqual(error.exception.status_code, 504)
        self.assertEqual(self.entry.episodes_watched, 2)
