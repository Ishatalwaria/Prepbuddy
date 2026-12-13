# Machine Learning and AI Engineering Basics

## Core ML concepts
Supervised learning learns from labelled examples (regression for continuous targets, classification for categories); unsupervised learning finds structure in unlabelled data (clustering, dimensionality reduction). The bias–variance trade-off: underfitting means high bias, overfitting means high variance. Regularisation (L1, L2, dropout), more data and cross-validation reduce overfitting.

## Evaluation
Split data into training, validation and test sets and never tune on the test set. For classification use precision, recall, F1-score and ROC-AUC, not only accuracy, especially on imbalanced data. For regression use MAE, RMSE and R².

## Deep learning and LLMs
Neural networks learn with gradient descent and backpropagation. Transformers use self-attention to model relationships between tokens and power large language models. LLMs are pretrained on large text corpora and can be adapted with prompting, fine-tuning or retrieval.

## Retrieval-augmented generation (RAG)
RAG grounds an LLM's answer in external knowledge: documents are split into chunks, each chunk is converted into an embedding vector, and the vectors are stored in a vector database. At query time the question is embedded, the nearest chunks are retrieved by cosine similarity, and they are added to the prompt. RAG reduces hallucination and keeps knowledge current without retraining. Key design choices: chunk size and overlap, the embedding model, the number of chunks retrieved, metadata filters (such as per-user access), and evaluating retrieval quality.

## Responsible AI engineering
Validate and constrain model output (for example with JSON schemas), defend against prompt injection by separating instructions from untrusted data, monitor cost and latency, add fallbacks when the model is unavailable, and protect personal data.
