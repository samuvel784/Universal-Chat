import 'dotenv/config';
import app from './index.js';

const PORT = parseInt(process.env.PORT || '4000', 10);
app.listen(PORT, () => {
  console.log(`API dev server running on http://localhost:${PORT}`);
});
