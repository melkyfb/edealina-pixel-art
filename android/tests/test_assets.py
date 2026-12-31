import pathlib, tempfile, unittest, sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import prepare_assets
ROOT=pathlib.Path(__file__).resolve().parents[2]
class FamilyAssets(unittest.TestCase):
    def test_packaging_is_deterministic_and_isolated(self):
        before=(ROOT/'index.html').read_bytes()
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            prepare_assets.generate(ROOT,pathlib.Path(a))
            prepare_assets.generate(ROOT,pathlib.Path(b))
            one=(pathlib.Path(a)/'index.html').read_text()
            two=(pathlib.Path(b)/'index.html').read_text()
            self.assertEqual(one,two)
            self.assertEqual(before,(ROOT/'index.html').read_bytes())
            self.assertIn('FamilyControl',one)
            self.assertIn('edealina.family-progress.v1',one)
            self.assertNotIn('getCurrentPosition(',one)
            self.assertNotIn('navigator.permissions.query',one)
            self.assertNotIn('serviceWorker.register',one)
            self.assertNotIn('api.open-meteo.com',one)
            self.assertIn('familyDisplayAlias(p.id)',one)
            self.assertIn('familyDisplayAlias(e.playerId',one)
            self.assertIn('alias.readOnly=true',one)
            self.assertTrue('FamilyControl?.requestAccess' in one)
            self.assertIn('connect-src https://edealina-multiplayer.vercel.app/api/multiplayer',one)
            self.assertTrue((pathlib.Path(a)/'credits.html').is_file())
    def test_replace_rejects_missing_and_duplicate_anchors(self):
        for text in ['abc','xx xx']:
            with self.assertRaises(ValueError): prepare_assets.once(text,'xx','new')
if __name__=='__main__': unittest.main()
