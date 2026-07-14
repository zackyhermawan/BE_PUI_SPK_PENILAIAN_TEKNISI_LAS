const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const routes = require("./routes");

dotenv.config();


const app = express();


app.use(cors());
app.use(express.json());
app.use("/api", routes);

app.get('/', (req, res) => {
  res.send('Hello, World!');
});

module.exports = app;

if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, "0.0.0.0", () => console.log(`Server running on port ${PORT}`));
}