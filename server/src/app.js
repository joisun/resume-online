require('dotenv').config({ path: __dirname + '/.env' });

const express = require('express');
const bodyParser = require('body-parser');
const database = require('./database.js');
const router = require('./router.js');

const app = express();

app.use('*', function (req, res, next) {
    res.header('Access-Control-Allow-Origin', '*');
    res.header(
        'Access-Control-Allow-Headers',
        'Content-Type,Content-Length,Authorization,Accept,X-Requested-With,x-auth-token'
    );
    res.header('Access-Control-Allow-Methods', 'POST,GET,PUT,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
    }
    next();
});

app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());
app.use(router);

const port = 4000;

database
    .ensureSchema()
    .then(() => {
        app.listen(port, function () {
            console.log('http://localhost:' + port);
        });
    })
    .catch((err) => {
        console.error('Database schema init failed:', err);
        process.exit(1);
    });
