FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

ENV PORT=3101
EXPOSE 3101

CMD ["npm", "start"]
