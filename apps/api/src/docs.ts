const CDN = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0';

export const docsPage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>UPEX Sapphire API docs</title>
    <link rel="stylesheet" href="${CDN}/swagger-ui.css" integrity="sha384-z/AtSaOHGn5MJ5auAHXUypohywlIWLBZo1jeGmhdpVIbCnFhxAH92cwdV41oyINc" crossorigin="anonymous" />
    <script>
      let scheme = null;
      try {
        scheme = localStorage.getItem('color-scheme');
      } catch {}
      if (scheme === 'dark' || (scheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) {
        document.documentElement.classList.add('dark-mode');
      }
    </script>
    <style>
      body { margin: 0; }
      html.dark-mode { background: #1c2022; color-scheme: dark; }
    </style>
  </head>
  <body>
    <div id="docs"><p style="font-family: system-ui; padding: 1rem">Loading the API docs. The raw contract is at <a href="./openapi.json">openapi.json</a>.</p></div>
    <script src="${CDN}/swagger-ui-bundle.js" integrity="sha384-fUpRgC19yPykTqzdrUbdAg8NTiu16NEKf9U12J+IJWCg8/1mEI8f2+PEIz60Wyd+" crossorigin="anonymous"></script>
    <script>
      SwaggerUIBundle({ url: './openapi.json', dom_id: '#docs', deepLinking: true, persistAuthorization: true, validatorUrl: null });
    </script>
  </body>
</html>
`;
