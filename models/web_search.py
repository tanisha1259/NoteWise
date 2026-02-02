# web_search.py — optional SerpAPI wrapper

import os
import requests

API_KEY = os.getenv("WEB_SEARCH_API_KEY")
PROVIDER = os.getenv("WEB_SEARCH_PROVIDER", "serpapi")

def web_search(query: str):
    if not API_KEY:
        return ""

    try:
        if PROVIDER == "serpapi":
            url = "https://serpapi.com/search"
            params = {"api_key": API_KEY, "q": query, "num": 5}
            r = requests.get(url, params=params).json()
            results = r.get("organic_results", [])
            out = []
            for item in results[:5]:
                title = item.get("title", "")
                snippet = item.get("snippet", "")
                out.append(f"{title} — {snippet}")
            return "\n".join(out)

        # You can add Bing, Google CSE etc. here later

    except Exception as e:
        return f"[Web search error: {e}]"

    return ""
