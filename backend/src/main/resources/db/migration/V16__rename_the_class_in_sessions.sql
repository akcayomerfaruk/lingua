-- A session stores the signed-in user as a serialized Java object, which begins with the name of its class
-- and the length of that name. The package was renamed, so the open sessions get the new name and stay open.
update spring_session_attributes
set attribute_bytes = decode(replace(encode(attribute_bytes, 'hex'),
    encode('\x0023'::bytea || convert_to('com.lingua.account.AccountPrincipal', 'UTF8'), 'hex'),
    encode('\x0026'::bytea || convert_to('com.vocafolio.account.AccountPrincipal', 'UTF8'), 'hex')), 'hex')
where position(convert_to('com.lingua.account.AccountPrincipal', 'UTF8') in attribute_bytes) > 0;
