with open('host.html', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. When opening MR modal → call modal-open API
old = """  // El selector ya tiene los 6 grados fijos en el HTML — solo resetear resultado
  mrSelectedNum=null; mrSelectedListId=null;
  document.getElementById('mrSpinResult').innerHTML='—';
  document.getElementById('mrConfirmBtn').disabled=true;
  document.getElementById('mrModal').classList.add('open');
  drawMRWheel(mrAngle);
});"""

new = """  // El selector ya tiene los 6 grados fijos en el HTML — solo resetear resultado
  mrSelectedNum=null; mrSelectedListId=null;
  document.getElementById('mrSpinResult').innerHTML='—';
  document.getElementById('mrConfirmBtn').disabled=true;
  document.getElementById('mrModal').classList.add('open');
  drawMRWheel(mrAngle);
  api('POST','/api/master-round/modal-open'); // notifica al Guest
});"""

content = content.replace(old, new)

# 2. Cancel button → call modal-close
old = """document.getElementById('mrCancelBtn').addEventListener('click', ()=>document.getElementById('mrModal').classList.remove('open'));"""
new = """document.getElementById('mrCancelBtn').addEventListener('click', ()=>{
  document.getElementById('mrModal').classList.remove('open');
  api('POST','/api/master-round/modal-close'); // Guest vuelve al estado inicial
});"""
content = content.replace(old, new)

# 3. Save the file
with open('host.html', 'w', encoding='utf-8') as f:
    f.write(content)

print("host.html patched successfully!")
print("modal-close present:", 'modal-close' in content)