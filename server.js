const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'change-this-admin-key';
const ADMIN_WHATSAPP = process.env.ADMIN_WHATSAPP || '918149518816';
const DATA_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(DATA_DIR, {recursive:true});

const storage = multer.diskStorage({
  destination: (req,file,cb)=>cb(null,DATA_DIR),
  filename: (req,file,cb)=>cb(null,Date.now()+'-'+crypto.randomBytes(5).toString('hex')+path.extname(file.originalname).toLowerCase())
});
const upload = multer({
  storage,
  limits:{fileSize:200*1024*1024},
  fileFilter:(req,file,cb)=>{
    const ok = file.fieldname==='video' ? file.mimetype.startsWith('video/') :
      file.fieldname==='paymentScreenshot' ? file.mimetype.startsWith('image/') : false;
    cb(ok?null:new Error('Unsupported file type'),ok);
  }
});
const ordersFile=path.join(__dirname,'orders.json');
function readOrders(){try{return JSON.parse(fs.readFileSync(ordersFile,'utf8'));}catch{return [];}}
function saveOrders(data){fs.writeFileSync(ordersFile,JSON.stringify(data,null,2));}

app.use(express.static(path.join(__dirname,'public')));
app.post('/api/orders',upload.fields([{name:'video',maxCount:1},{name:'paymentScreenshot',maxCount:1}]),(req,res)=>{
 try{
  const {customerName,whatsapp,instructions=''}=req.body;
  if(!customerName||!whatsapp||!req.files?.video?.[0]||!req.files?.paymentScreenshot?.[0])
    return res.status(400).json({error:'Please complete all required fields.'});
  const orderId='REEL-'+Date.now().toString().slice(-8);
  const order={orderId,customerName,whatsapp,instructions,video:req.files.video[0].filename,
    paymentScreenshot:req.files.paymentScreenshot[0].filename,createdAt:new Date().toISOString(),paymentStatus:'Pending'};
  const orders=readOrders();orders.unshift(order);saveOrders(orders);
  res.json({ok:true,orderId});
 }catch(e){res.status(500).json({error:'Could not save request.'});}
});
app.get('/admin',(req,res)=>{
 if(req.query.key!==ADMIN_KEY)return res.status(401).send('Unauthorized. Add your admin key in the URL.');
 const orders=readOrders();
 const rows=orders.map(o=>{const msg=encodeURIComponent(`New reel editing request ${o.orderId}. Customer: ${o.customerName}. WhatsApp: ${o.whatsapp}. Please open admin page to review uploaded video and payment screenshot.`);return `<tr><td>${o.orderId}</td><td>${escapeHtml(o.customerName)}</td><td>${escapeHtml(o.whatsapp)}</td><td>${escapeHtml(o.instructions||'')}</td><td><a href="/uploads/${encodeURIComponent(o.video)}">Video</a></td><td><a href="/uploads/${encodeURIComponent(o.paymentScreenshot)}">Payment screenshot</a></td><td>${o.paymentStatus}</td><td>${o.createdAt}</td><td><a href="https://wa.me/${ADMIN_WHATSAPP}?text=${msg}" target="_blank" rel="noopener">WhatsApp admin</a></td></tr>`}).join('');
 res.send(`<!doctype html><meta name="viewport" content="width=device-width"><title>Orders</title><style>body{font:14px Arial;padding:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:8px;text-align:left}th{background:#eee}</style><h1>Editing Requests</h1><p>Payment status must be checked manually.</p><table><tr><th>Order</th><th>Name</th><th>WhatsApp</th><th>Instructions</th><th>Video</th><th>Proof</th><th>Payment</th><th>Date</th><th>WhatsApp</th></tr>${rows}</table>`);
});
app.use('/uploads',express.static(DATA_DIR));
app.use((err,req,res,next)=>res.status(400).json({error:err.message||'Upload error'}));
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
app.listen(PORT,()=>console.log(`Website running on port ${PORT}`));
