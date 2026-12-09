insert into careline.doctors values
  (1,'Dr Asha Sen','General Medicine'), (2,'Dr Neel Rao','Cardiology'),
  (3,'Dr Mira Das','Dermatology'), (4,'Dr Tara Roy','Pediatrics'),
  (5,'Dr Dev Shah','Orthopedics')
on conflict (id) do nothing;

insert into careline.slots (doctor_id, starts_at)
select id, (demo_date + time '09:00' + (id - 1) * interval '30 minutes') at time zone 'Asia/Kolkata'
from careline.doctors cross join (values (date '2026-12-14'), (date '2026-12-15')) as days(demo_date)
where id between 1 and 5
on conflict (doctor_id, starts_at) do nothing;
