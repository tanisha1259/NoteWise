# models/embedding_model.py
# GPU-accelerated embeddings + FAISS helpers
# Compatible with existing app.py imports

import os
import pickle
import faiss
import numpy as np
import torch
from sentence_transformers import SentenceTransformer

# ---------------------
# GLOBAL EMBEDDING MODEL (GPU)
# ---------------------
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

EMBED_MODEL = SentenceTransformer(
    "BAAI/bge-base-en-v1.5",
    device=DEVICE
)
EMBED_MODEL.max_seq_length = 512


# ---------------------
# PATH HELPERS
# ---------------------
def session_dir(session_id):
    return os.path.join("sessions", session_id)


def index_path(session_id):
    return os.path.join(session_dir(session_id), "embeddings.index")


def chunks_path(session_id):
    return os.path.join(session_dir(session_id), "chunks.pkl")


# ---------------------
# BUILD / UPDATE FAISS
# ---------------------
def build_faiss_index(batch_data, session_id, append=False):
    """
    batch_data format:
    {
      filename: [
        {"page": 1, "text": "..."},
        ...
      ]
    }
    """
    texts = []

    for pages in batch_data.values():
        for p in pages:
            text = p.get("text", "").strip()
            if text:
                texts.append(text)

    if not texts:
        return

    embeddings = EMBED_MODEL.encode(
        texts,
        batch_size=32,
        convert_to_numpy=True,
        normalize_embeddings=True
    ).astype(np.float32)

    dim = embeddings.shape[1]

    if append and os.path.exists(index_path(session_id)):
        index = faiss.read_index(index_path(session_id))
        with open(chunks_path(session_id), "rb") as f:
            chunks = pickle.load(f)
    else:
        index = faiss.IndexFlatIP(dim)
        chunks = []

    index.add(embeddings)
    chunks.extend(texts)

    os.makedirs(session_dir(session_id), exist_ok=True)
    faiss.write_index(index, index_path(session_id))

    with open(chunks_path(session_id), "wb") as f:
        pickle.dump(chunks, f)


# ---------------------
# SEARCH FAISS
# ---------------------
def search_faiss(query, session_id, top_k=5):
    """
    Returns top-k relevant text chunks
    """
    if not os.path.exists(index_path(session_id)):
        return []

    index = faiss.read_index(index_path(session_id))
    with open(chunks_path(session_id), "rb") as f:
        chunks = pickle.load(f)

    query_vec = EMBED_MODEL.encode(
        query,
        convert_to_numpy=True,
        normalize_embeddings=True
    ).astype(np.float32)

    scores, indices = index.search(np.array([query_vec]), top_k)

    results = []
    for idx in indices[0]:
        if 0 <= idx < len(chunks):
            results.append(chunks[idx])

    return results
