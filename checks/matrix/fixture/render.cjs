require('./' + process.argv[2]);
const { hello } = require('handlebars/runtime').templates;
console.log(hello(require('./data.json')).trim());
