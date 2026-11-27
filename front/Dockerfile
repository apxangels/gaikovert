FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html app.js /usr/share/nginx/html/
COPY design-system /usr/share/nginx/html/design-system
ARG PANEL_API_URL=http://localhost:8001
RUN sed -i "s|http://localhost:8001|${PANEL_API_URL}|g" /usr/share/nginx/html/index.html
EXPOSE 80
