FROM apify/actor-node:22

COPY package*.json ./

RUN npm --quiet set progress=false \
 && npm install --omit=dev --no-audit --no-fund \
 && node -e "import('patchright').then(m => console.log('patchright OK:', Object.keys(m)))" \
 && echo "Dependencies installed"

COPY . ./

CMD npm start --silent
