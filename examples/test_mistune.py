import unittest

import mistune

from mistune_code_embed import CodeEmbedMixin


class Renderer(CodeEmbedMixin, mistune.HTMLRenderer):
    pass


markdown = mistune.create_markdown(escape=True, renderer=Renderer())


class Fences(unittest.TestCase):
    def test_metadata(self):
        rendered = markdown('~~~ts id=sample file="two words.ts" start=10 highlight=11 wrap\na\nb\n~~~')
        self.assertIn('language="ts" id="sample" file="two words.ts" start="10" highlight="11" wrap=""', rendered)
        self.assertIn("<pre><code>a\nb</code></pre>", rendered)

    def test_readonly(self):
        rendered = markdown("~~~py highlight=2 readonly readonly=no\na\nb\n~~~")
        self.assertIn('<code-embed language="py" highlight="2" readonly="">', rendered)

    def test_escaped(self):
        rendered = markdown('~~~html onclick=bad file=\'"><img>\'\n</code><script>\n~~~')
        self.assertNotIn("onclick", rendered)
        self.assertNotIn("<img", rendered)
        self.assertIn("&lt;script&gt;", rendered)

    def test_fallback(self):
        self.assertIn("<pre><code>", markdown('~~~ts file="unterminated\ntext\n~~~'))
        self.assertNotIn("<code-embed", markdown("~~~\ntext\n~~~"))


if __name__ == "__main__":
    unittest.main()
