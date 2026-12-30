-- Ejecutar DESPUÉS de crear el usuario en Authentication > Users > Add user (con "Auto Confirm User").
-- Cambia el correo si hace falta. Al entrar por primera vez, la aplicación pide una contraseña nueva.
insert into public.perfiles (user_id, correo, nombre, rol)
select id, lower(email), 'Sebastian', 'admin' from auth.users where lower(email) = 'mercadeo@ubcuarenta.co'
on conflict (user_id) do nothing;
select nombre, correo, rol from public.perfiles;  -- debe salir 1 fila
