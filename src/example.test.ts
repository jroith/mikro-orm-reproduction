import {
  Entity,
  ManyToOne,
  MikroORM,
  OneToOne,
  PrimaryKey,
  Property,
} from "@mikro-orm/sqlite";

@Entity()
class Target {
  @PrimaryKey()
  name: string;

  @Property()
  lostAttribute: string;

  constructor(name: string, lostAttribute: string) {
    this.name = name;
    this.lostAttribute = lostAttribute;
  }
}

@Entity()
class Step {
  @PrimaryKey()
  name: string;

  @OneToOne({
    entity: () => Target,
    nullable: false,
    owner: true,
    primary: true,
  })
  target!: Target;

  constructor(name: string) {
    this.name = name;
  }
}

@Entity()
class User {
  @Property()
  name: string;

  @ManyToOne({
    entity: () => Step,
    nullable: false,
    primary: true, // it seems like the composite primary key is important for reproduction
  })
  step!: Step;

  @ManyToOne({
    entity: () => Target,
    nullable: false,
    primary: true, // it seems like the composite primary key is important for reproduction
  })
  direct!: Target;

  constructor(name: string) {
    this.name = name;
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
  const target1 = orm.em.create(Target, {
    name: "test-target1",
    lostAttribute: "target1",
  });

  const target2 = orm.em.create(Target, {
    name: "test-target2",
    lostAttribute: "target2",
  });

  const target3 = orm.em.create(Target, {
    name: "test-target3",
    lostAttribute: "target3",
  });

  const step = orm.em.create(Step, { name: "Step1", target: target1 });
  const step2 = orm.em.create(Step, { name: "Step2", target: target3 });

  orm.em.create(User, { name: "User1", direct: target2, step });
  orm.em.create(User, { name: "User2", direct: target1, step: step2 });

  await orm.em.flush();
  orm.em.clear();

  const users = await orm.em.find(
    User,
    {},
    {
      fields: [
        "direct.name",
        "direct.lostAttribute",
        "step.name",
        "step.target.name", // load target so we loose the lostAttribute on the next row
      ],
      orderBy: [{ name: "asc" }], // change to desc to see that the order of rows matters
      disableIdentityMap: false, // either way the bug occurs.
    },
  );

  // console.log(users);

  const allDirectAttributes = users.map((u) => u.direct.lostAttribute);

  const missingAttributeIndex = allDirectAttributes.findIndex(
    (it) => it == null,
  );

  expect(missingAttributeIndex).toBe(-1);
});
