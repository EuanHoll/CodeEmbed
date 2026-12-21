"""Mixin for Mistune 3 renderers. Only code fences opt into CodeEmbed."""

import html
import re
import shlex


class CodeEmbedMixin:
    def block_code(self, code: str, info: str | None = None) -> str:
        try:
            parts = shlex.split(info or "")
        except ValueError:
            parts = []
        if not parts or not re.fullmatch(r"[a-zA-Z0-9_+#.-]+", parts[0]):
            return super().block_code(code, info=None)

        attrs = {"language": parts[0]}
        for item in parts[1:]:
            name, sep, value = item.partition("=")
            if not sep and name in {"wrap", "focus", "readonly"}:
                attrs[name] = ""
            elif sep and name in {"file", "theme", "start", "highlight", "added", "removed"}:
                attrs[name] = value
            elif name == "id" and re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]*", value):
                attrs[name] = value
        params = " ".join(f'{key}="{html.escape(value, quote=True)}"' for key, value in attrs.items())
        source = html.escape(code.removesuffix("\n"), quote=False)
        return f"<code-embed {params}><pre><code>{source}</code></pre></code-embed>\n"
