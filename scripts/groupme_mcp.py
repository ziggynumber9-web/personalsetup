"""Start the GroupMe MCP server so it works behind the cloud session's proxy.

groupme-mcp-server 0.5.0 builds its own httpx2 transport, which ignores the
HTTPS_PROXY variable. In Claude Code cloud sessions every outbound request has
to go through that proxy (it also adds the GroupMe token), so without this the
server fails with ConnectError. This launcher makes new transports use
HTTPS_PROXY when it is set, then runs the unmodified server.
"""

import os

import httpx2

_proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")

if _proxy:
    _Original = httpx2.AsyncHTTPTransport

    class _ProxiedTransport(_Original):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("proxy", _proxy)
            super().__init__(*args, **kwargs)

    httpx2.AsyncHTTPTransport = _ProxiedTransport

from groupme_mcp_server.__main__ import main  # noqa: E402

if __name__ == "__main__":
    main()
