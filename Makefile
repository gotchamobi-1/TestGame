.PHONY: dev

# Hot-reloading dev server rendered by the gCode live canvas.
dev:
	cd backend && pip install -r requirements.txt && \
		uvicorn app.main:app --reload --host 0.0.0.0 --port 8211
