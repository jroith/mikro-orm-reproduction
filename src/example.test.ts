import {
  Entity,
  Formula,
  MikroORM,
  PrimaryKey,
  Property,
} from "@mikro-orm/sqlite";

@Entity()
class User {
  @PrimaryKey()
  id!: number;

  @Formula("upper(name)")
  upperName?: string;

  @Property()
  name: string;

  @Property({ unique: true })
  email: string;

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

test("basic CRUD example", async () => {
  orm.em.create(User, { name: "Foo", email: "foo" });
  await orm.em.flush();
  orm.em.clear();

  const knex = orm.em.getKnex();

  const qb = orm.em.createQueryBuilder(User);

  // The following line would select a @Formula and it works:
  // qb.select("upperName");

  // Problem 1: We cannot use this syntax to produce an "as" for formulas that we _can_ use for regular columns.
  //            Instead this line will be treated like a normal database field
  qb.select({ renamed: "upperName" } as any);

  // Problem 2: they typing here does not work so the "as any" is needed, but the query does what I would expected.
  // qb.select({ renamed: "email" } as any);
  const result = await qb.execute();

  expect(result).toEqual([{ renamed: "FOO" }]);
});
