import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.catalog import service
from app.catalog.models import AnimeBase
from app.catalog.router import router
from app.catalog.schema import AnimeDetails


class CatalogSearchTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def search(self, results):
        with patch.object(service.shikimori, "search_anime", return_value=results):
            return self.client.get("/catalog/search", params={"q": "Example"})

    def test_bad_item_does_not_hide_valid_search_matches(self):
        raw = {"id": 10, "name": "Example", "status": "released", "episodes": 12}
        response = self.search([raw, {}, {**raw, "id": 20}])
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["external_id"] for item in response.json()], ["10", "20"])

    def test_empty_results_are_distinct_from_a_broken_response(self):
        response = self.search([])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])
        for invalid in ([{}], {"error": "upstream failure"}):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.search(invalid).status_code, 502)


class CatalogPosterTests(unittest.TestCase):
    def test_refresh_keeps_existing_cover_until_a_new_one_is_available(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        AnimeBase.__table__.create(engine)
        details = AnimeDetails(external_id="10", anime_url="10", title="Example",
                               airing_status="ongoing", genres=[])
        old, new = "https://example.test/old.jpg", "https://example.test/new.jpg"
        with Session(engine) as session:
            for incoming, expected in ((None, None), (old, old), (None, old), (new, new)):
                with self.subTest(incoming=incoming, expected=expected):
                    item = service.get_or_create_anime(
                        session, details.model_copy(update={"poster_url": incoming})
                    )
                    session.commit()
                    self.assertEqual(item.poster_url, expected)
