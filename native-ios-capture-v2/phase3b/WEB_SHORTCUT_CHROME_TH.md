# Shortcut เว็บเดิม — เปิด Chrome เดิม ไม่สั่งเปิดแท็บใหม่

ระบบหลักยังเป็น Web V6.0.6: https://zilswe.github.io/pangyaxlab-calculator/v5/

1. เปิด Chrome บน iPhone เข้า URL นี้ด้วยตนเองหนึ่งครั้ง เก็บ bookmark และคงแท็บ Calculator นี้ไว้
2. เปิด Shortcuts แก้ Shortcut เว็บที่ผูก Action Button ให้เป็น:
   - **Take Screenshot**
   - **Copy to Clipboard** โดยเลือก output ภาพจาก Take Screenshot
   - **Open App → Chrome**
3. เอา action **Open URL/Open URLs** ที่ใช้เปิด `/v5/` ทุกครั้งออกจาก Shortcut นี้ แทนด้วย action Open App ของ Shortcuts แล้วเลือกแอป Chrome ไม่ใช่ Open URL in Chrome/Search Web
4. ไป Settings → Action Button → Shortcut เลือก Shortcut เว็บที่แก้แล้ว กดค้างเพื่อเรียกตาม gesture ของ iOS
5. เมื่อกลับ Chrome กด **นำเข้าภาพจากคลิปบอร์ด** ในเว็บเดิม อนุญาต paste เมื่อระบบถามตามเดิม

`Open App → Chrome` มีหน้าที่นำ Chrome ขึ้นหน้า ไม่สั่งสร้างแท็บใหม่ แต่ไม่ได้เลือก URL/แท็บ Calculator ให้เอง หาก Chrome อยู่แท็บอื่นหรือแท็บถูกปิด ให้เลือก bookmark/แท็บ `/v5/` ด้วยตนเองก่อนใช้ต่อ อย่าเติม Open URL กลับเข้า loop เพื่อบังคับตำแหน่ง

ไม่ลบแท็บอื่น ไม่ล้าง Chrome/Safari data ไม่ย้าย Profile อัตโนมัติ Safari กับ Chrome อาจมีข้อมูลคนละชุด หากเปลี่ยน browser ให้ Export จากที่มีข้อมูลจริงแล้ว Merge JSON ด้วยตนเอง โดยเก็บ backup ต้นฉบับไว้

นี่เป็นการแก้ **คู่มือ** เท่านั้น ไม่ได้แก้ Shortcut บน iPhone แทนผู้ใช้หรือเปลี่ยนเว็บไซต์

แยกจาก Shortcut Native ซึ่งใช้ `Take Screenshot → XLab Intent` โดยไม่ใช้ Clipboard และไม่เปิด Chrome
