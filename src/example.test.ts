import {
  Collection,
  Entity,
  ManyToMany,
  MikroORM,
  PrimaryKey,
  Property,
} from "@mikro-orm/sqlite";

@Entity()
class RelatedStuff {
  @PrimaryKey()
  id!: number;

  @Property()
  name: string;

  constructor(name: string, email: string) {
    this.name = name;
  }
}

@Entity()
class User {
  @PrimaryKey()
  id!: number;

  @Property()
  name: string;

  @Property({ unique: true })
  email: string;

  @ManyToMany({
    entity: () => RelatedStuff,
  })
  stuffs = new Collection<RelatedStuff>(this);

  constructor(name: string, email: string) {
    this.name = name;
    this.email = email;
  }
}

let orm: MikroORM;

beforeAll(async () => {
  orm = await MikroORM.init({
    dbName: ":memory:",
    entities: [User],
    debug: ["query", "query-params"],
    allowGlobalContext: true, // only for testing
  });
  await orm.schema.refreshDatabase();
});

afterAll(async () => {
  await orm.close(true);
});

test("collection limit problem", async () => {
  const user1 = orm.em.create(User, { name: "Foo1", email: "foo" });

  user1.stuffs.add(orm.em.create(RelatedStuff, { name: "Stuff1" }));
  user1.stuffs.add(orm.em.create(RelatedStuff, { name: "Stuff2" }));
  user1.stuffs.add(orm.em.create(RelatedStuff, { name: "Stuff3" }));

  const user2 = orm.em.create(User, { name: "Foo2", email: "foo2" });

  user2.stuffs.add(orm.em.create(RelatedStuff, { name: "Stuffb" }));

  const user3 = orm.em.create(User, { name: "Foo3", email: "foo3" });
  user3.stuffs.add(orm.em.create(RelatedStuff, { name: "Stuffc" }));

  await orm.em.flush();
  orm.em.clear();

  // NOTE: This results in a query:
  //
  // [query] select `u0`.`related_stuff_id`, `u0`.`user_id`, `r1`.`id` as `r1__id`,
  // `r1`.`name` as `r1__name` from `user_stuffs` as `u0`
  // inner join `related_stuff` as `r1` on `u0`.`related_stuff_id` = `r1`.`id`
  // where `u0`.`user_id` in (1, 2, 3)
  // limit 3 [took 1 ms, 3 results]
  //
  // NOTE that the limit 3 is wrong on this select. It should ONLY be applied to the main query.

  const users = await orm.em.findByCursor(
    User,
    {},
    {
      first: 2,
      orderBy: [{ id: "asc" }],
      populate: ["*"],
    },
  );

  const secondUser = users.items.find((u) => u.name === "Foo2");

  expect(secondUser?.stuffs.length).toBe(1);
});
