import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.catalog.router import router
from app.integrations import shikimori


class CatalogSearchScopeTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.kinds = ("tv", "movie", "ova", "ona", "special", "tv_special",
                      "music", "pv", "cm")
        self.results = [
            {"id": i, "name": "Example", "status": "released", "kind": kind}
            for i, kind in enumerate(self.kinds, 1)
        ]

    def upstream(self, path, **params):
        self.assertEqual(path, "")
        self.assertEqual(params["search"], "Example")
        self.assertEqual(params["limit"], 20)
        if "kind" not in params:
            return self.results
        return [item for item in self.results if item["kind"] in params["kind"].split(",")]

    def test_anime_list_search_keeps_only_supported_media_formats(self):
        with patch.object(shikimori, "_get", side_effect=self.upstream) as get:
            resp = self.client.get("/catalog/search", params={"q": "Example", "anime_list": "true"})
        self.assertEqual(resp.status_code, 200)
        get.assert_called_once_with("", search="Example", limit=20,
                                    kind="tv,movie,ova,ona,special,tv_special")
        self.assertEqual([item["external_id"] for item in resp.json()], list("123456"))

    def test_general_catalog_keeps_all_formats(self):
        for scope in ({}, {"anime_list": "false"}):
            with self.subTest(scope=scope), patch.object(shikimori, "_get", side_effect=self.upstream) as get:
                resp = self.client.get("/catalog/search", params={"q": "Example", **scope})
                self.assertEqual(resp.status_code, 200)
                get.assert_called_once_with("", search="Example", limit=20)
                self.assertEqual([item["external_id"] for item in resp.json()], list("123456789"))

if __name__ == "__main__":
    unittest.main()
