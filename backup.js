'use strict';
// Password-protected portable backups. The password/key is never persisted.
const BACKUP_FORMAT='patri-encrypted-backup';
const BACKUP_ITERATIONS=600000;
const BACKUP_MAX_BYTES=30*1024*1024;
function toBase64(bytes){
 let text='';
 for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(text);
}
function fromBase64(text){
 if(typeof text!=='string'||text.length>BACKUP_MAX_BYTES*2||!/^[A-Za-z0-9+/]*={0,2}$/.test(text))throw Error('Fișier de backup invalid.');
 const decoded=atob(text),bytes=new Uint8Array(decoded.length);
 for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
 return bytes;
}
function isEncryptedBackup(raw){return raw&&raw.format===BACKUP_FORMAT;}
async function backupKey(password,salt,usage){
 if(!globalThis.crypto?.subtle)throw Error('Criptarea necesită HTTPS sau localhost.');
 const enc=new TextEncoder();
 const source=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:BACKUP_ITERATIONS},source,{name:'AES-GCM',length:256},false,[usage]);
}
async function encryptJournalBackup(journal,password){
 if(typeof password!=='string'||password.length===0)throw Error('Introdu o parolă pentru backup.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),enc=new TextEncoder();
 const key=await backupKey(password,salt,'encrypt');
 const plain=enc.encode(JSON.stringify(journal));
 if(plain.length>BACKUP_MAX_BYTES)throw Error('Jurnalul este prea mare pentru export.');
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(BACKUP_FORMAT+'-1')},key,plain));
 return {format:BACKUP_FORMAT,version:1,kdf:'PBKDF2-SHA256',iterations:BACKUP_ITERATIONS,cipher:'AES-256-GCM',salt:toBase64(salt),iv:toBase64(iv),ciphertext:toBase64(ciphertext)};
}
async function decryptJournalBackup(raw,password){
 if(!isEncryptedBackup(raw)||raw.version!==1||raw.kdf!=='PBKDF2-SHA256'||raw.iterations!==BACKUP_ITERATIONS||raw.cipher!=='AES-256-GCM')throw Error('Format de backup criptat necunoscut.');
 if(typeof password!=='string'||!password)throw Error('Introdu parola de backup.');
 const salt=fromBase64(raw.salt),iv=fromBase64(raw.iv),ciphertext=fromBase64(raw.ciphertext);
 if(salt.length!==16||iv.length!==12||ciphertext.length<16||ciphertext.length>BACKUP_MAX_BYTES+16)throw Error('Fișier de backup invalid.');
 const key=await backupKey(password,salt,'decrypt');
 let plain;
 try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(BACKUP_FORMAT+'-1')},key,ciphertext);}
 catch{throw Error('Parola este greșită sau fișierul a fost deteriorat.');}
 return JSON.parse(new TextDecoder().decode(plain));
}
