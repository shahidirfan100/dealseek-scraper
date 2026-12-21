FROM apify/actor-node:22

COPY package*.json ./

RUN npm --quiet set progress=false \
 && npm install --omit=dev --no-audit --no-fund \
 && node -e "import('impit').then(m => console.log('impit OK:', Object.keys(m)))" \
 && echo "Dependencies installed"

COPY . ./

CMD npm start --silent
