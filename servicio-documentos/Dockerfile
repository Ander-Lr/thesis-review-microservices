FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
# LibreOffice convierte el Word a PDF tal como se ve en Word: tablas, cuadros de texto, numeración y estilos
# Las fuentes Liberation, Carlito y Caladea ocupan lo mismo que Times New Roman, Arial, Calibri y Cambria
RUN apt-get update \
    && apt-get install -y --no-install-recommends libreoffice-writer-nogui \
       fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# El servicio y el procesador corren con un usuario sin privilegios
RUN useradd --create-home app && mkdir -p /app/almacen && chown -R app /app
USER app
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
