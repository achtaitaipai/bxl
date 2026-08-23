-- Custom SQL migration file, put your code below! --

-- The picture Google used to hand over with the `profile` scope, which is no
-- longer asked for. Nothing reads this column — a face comes from
-- `user_profile.avatar_seed` — so what is left in it is a third-party URL kept
-- for no reason. Data only: the column stays, because Better Auth's generated
-- schema owns it.
UPDATE `user` SET `image` = NULL WHERE `image` IS NOT NULL;
