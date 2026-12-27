FROM apify/actor-node-playwright-chrome:22-1.65.2

COPY package*.json ./

RUN npm --quiet set progress=false \
 && npm install --omit=dev --omit=optional --no-audit --no-fund \
 && node -e "import('patchright').then(m => console.log('patchright OK:', Object.keys(m)))" \
 && echo "Dependencies installed"

COPY . ./

CMD npm start --silent
