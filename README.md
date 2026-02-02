# Document Summarization and Question Answering System using OCR and RAG

This project is an AI-based academic assistant for understanding large, unstructured study materials such as PDFs, scanned notes, images, and presentation slides.

The system addresses limitations of traditional pipelines by handling mixed-content documents through a combination of native text extraction and OCR, followed by semantic retrieval and Retrieval-Augmented Generation (RAG) for document-grounded summarization and question answering.

---

## Features

- Supports PDFs, scanned documents, images, and PPT files  
- OCR-based text extraction with fallback for non-selectable text  
- Semantic retrieval using Sentence-BERT embeddings and FAISS  
- Local LLM-based generation using Retrieval-Augmented Generation (RAG)  
- Automatic document summarization and contextual question answering  
- NotebookLM-style learning tools:
  - Mindmaps  
  - Quizzes (MCQs)  
  - Flashcards  
  - Glossary / Definitions  
  - Cheatsheets  
  - Interview preparation questions  
- Session-based memory for uploaded files, embeddings, and chat history  
- Fully local execution — no external APIs, ensuring privacy and offline use  

---

## System Architecture

The system follows a modular pipeline:

1. **Document Ingestion**  
   Upload PDFs, images, scanned notes, or PPT files.

2. **Text Extraction**  
   - Direct text extraction for searchable PDFs  
   - OCR using Tesseract for scanned or image-based documents  

3. **Text Processing & Chunking**  
   Cleaned and segmented into semantically meaningful chunks.

4. **Embedding & Indexing**  
   SentenceTransformer embeddings indexed using FAISS for fast similarity search.

5. **Retrieval-Augmented Generation (RAG)**  
   Relevant chunks are retrieved and passed to a local LLM to generate grounded responses.

6. **Session Memory**  
   Stores extracted text, embeddings, chat history, and generated tools for continuity.

---

## Tech Stack

- **Backend**: Flask (Python)
- **OCR**: Tesseract OCR, PyMuPDF
- **Embeddings**: SentenceTransformers (SBERT)
- **Vector Store**: FAISS (CPU-based)
- **LLM Inference**: Ollama (Mistral / Llama models)
- **Frontend**: HTML, CSS, JavaScript (NotebookLM-style UI)
- **Storage**: JSON-based local session storage

---

## 💻 Hardware & Deployment

- Runs entirely on a local machine  
- GPU optional (CPU-supported pipeline)  
- No cloud services or paid APIs required  
