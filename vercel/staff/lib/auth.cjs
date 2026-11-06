const { createHash, timingSafeEqual } = require('node:crypto');
const digest = value => createHash('sha256').update(value).digest();

function staffAccess(req,res){
  const {STAFF_USERNAME:user,STAFF_PASSWORD:password,STAFF_CREDENTIAL_SHA256:hash=''}=process.env;
  const expected=/^[a-f0-9]{64}$/i.test(hash)?Buffer.from(hash,'hex'):user&&password?digest(user+':'+password):null;
  if(!expected){res.statusCode=503;res.end('Staff credentials are unavailable.');return false;}
  const credentials=/^Basic (\S+)$/i.exec(req.headers.authorization||'');
  const supplied=credentials?Buffer.from(credentials[1],'base64').toString('utf8'):'';
  if(!timingSafeEqual(digest(supplied),expected)){
    res.statusCode=401;
    res.setHeader('WWW-Authenticate','Basic realm="Mini Splash staff preview", charset="UTF-8"');
    res.end('Staff sign-in required.');return false;
  }
  return true;
}
module.exports={staffAccess};
