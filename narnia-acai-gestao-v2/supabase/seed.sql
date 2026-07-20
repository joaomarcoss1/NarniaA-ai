insert into app_users(display_name,normalized_name,role,is_active)
values ('João Marcos','joao marcos','admin',true) on conflict(normalized_name) do nothing;

with u as (select id from app_users where normalized_name='joao marcos')
insert into stock_locations(name,description,created_by)
select x.name,x.description,u.id from u cross join (values
 ('Casa da Mãe','Estoque residencial'),('Minha Casa','Estoque residencial')
) x(name,description) on conflict(name) do nothing;

with u as (select id from app_users where normalized_name='joao marcos')
insert into products(name,flavor,size_label,current_cost,sale_price,default_min_stock,created_by)
select x.name,x.flavor,x.size_label,x.cost,x.price,3,u.id from u cross join (values
 ('Açaí Maracujá 300 ml','Maracujá','300 ml',4.00,10.00),
 ('Açaí Maracujá 500 ml','Maracujá','500 ml',6.00,14.00),
 ('Açaí Leite Condensado e Ninho 300 ml','Leite condensado e Ninho','300 ml',4.50,11.00),
 ('Açaí Leite Condensado e Ninho 500 ml','Leite condensado e Ninho','500 ml',6.50,15.00),
 ('Açaí para Revenda 5 L',null,'5 L',45.00,70.00)
) x(name,flavor,size_label,cost,price);
