
/**
 * Client
**/

import * as runtime from './runtime/library.js';
import $Types = runtime.Types // general types
import $Public = runtime.Types.Public
import $Utils = runtime.Types.Utils
import $Extensions = runtime.Types.Extensions
import $Result = runtime.Types.Result

export type PrismaPromise<T> = $Public.PrismaPromise<T>


/**
 * Model SuperAdmin
 * 
 */
export type SuperAdmin = $Result.DefaultSelection<Prisma.$SuperAdminPayload>
/**
 * Model Company
 * 
 */
export type Company = $Result.DefaultSelection<Prisma.$CompanyPayload>
/**
 * Model CompanyAdminIdentity
 * 
 */
export type CompanyAdminIdentity = $Result.DefaultSelection<Prisma.$CompanyAdminIdentityPayload>
/**
 * Model SuperAdminAuditLog
 * 
 */
export type SuperAdminAuditLog = $Result.DefaultSelection<Prisma.$SuperAdminAuditLogPayload>

/**
 * Enums
 */
export namespace $Enums {
  export const CompanyStatus: {
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  TRIAL: 'TRIAL',
  ARCHIVED: 'ARCHIVED'
};

export type CompanyStatus = (typeof CompanyStatus)[keyof typeof CompanyStatus]

}

export type CompanyStatus = $Enums.CompanyStatus

export const CompanyStatus: typeof $Enums.CompanyStatus

/**
 * ##  Prisma Client ʲˢ
 *
 * Type-safe database client for TypeScript & Node.js
 * @example
 * ```
 * const prisma = new PrismaClient()
 * // Fetch zero or more SuperAdmins
 * const superAdmins = await prisma.superAdmin.findMany()
 * ```
 *
 *
 * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client).
 */
export class PrismaClient<
  ClientOptions extends Prisma.PrismaClientOptions = Prisma.PrismaClientOptions,
  const U = 'log' extends keyof ClientOptions ? ClientOptions['log'] extends Array<Prisma.LogLevel | Prisma.LogDefinition> ? Prisma.GetEvents<ClientOptions['log']> : never : never,
  ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs
> {
  [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['other'] }

    /**
   * ##  Prisma Client ʲˢ
   *
   * Type-safe database client for TypeScript & Node.js
   * @example
   * ```
   * const prisma = new PrismaClient()
   * // Fetch zero or more SuperAdmins
   * const superAdmins = await prisma.superAdmin.findMany()
   * ```
   *
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client).
   */

  constructor(optionsArg ?: Prisma.Subset<ClientOptions, Prisma.PrismaClientOptions>);
  $on<V extends U>(eventType: V, callback: (event: V extends 'query' ? Prisma.QueryEvent : Prisma.LogEvent) => void): PrismaClient;

  /**
   * Connect with the database
   */
  $connect(): $Utils.JsPromise<void>;

  /**
   * Disconnect from the database
   */
  $disconnect(): $Utils.JsPromise<void>;

/**
   * Executes a prepared raw query and returns the number of affected rows.
   * @example
   * ```
   * const result = await prisma.$executeRaw`UPDATE User SET cool = ${true} WHERE email = ${'user@email.com'};`
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $executeRaw<T = unknown>(query: TemplateStringsArray | Prisma.Sql, ...values: any[]): Prisma.PrismaPromise<number>;

  /**
   * Executes a raw query and returns the number of affected rows.
   * Susceptible to SQL injections, see documentation.
   * @example
   * ```
   * const result = await prisma.$executeRawUnsafe('UPDATE User SET cool = $1 WHERE email = $2 ;', true, 'user@email.com')
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $executeRawUnsafe<T = unknown>(query: string, ...values: any[]): Prisma.PrismaPromise<number>;

  /**
   * Performs a prepared raw query and returns the `SELECT` data.
   * @example
   * ```
   * const result = await prisma.$queryRaw`SELECT * FROM User WHERE id = ${1} OR email = ${'user@email.com'};`
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $queryRaw<T = unknown>(query: TemplateStringsArray | Prisma.Sql, ...values: any[]): Prisma.PrismaPromise<T>;

  /**
   * Performs a raw query and returns the `SELECT` data.
   * Susceptible to SQL injections, see documentation.
   * @example
   * ```
   * const result = await prisma.$queryRawUnsafe('SELECT * FROM User WHERE id = $1 OR email = $2;', 1, 'user@email.com')
   * ```
   *
   * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/raw-database-access).
   */
  $queryRawUnsafe<T = unknown>(query: string, ...values: any[]): Prisma.PrismaPromise<T>;


  /**
   * Allows the running of a sequence of read/write operations that are guaranteed to either succeed or fail as a whole.
   * @example
   * ```
   * const [george, bob, alice] = await prisma.$transaction([
   *   prisma.user.create({ data: { name: 'George' } }),
   *   prisma.user.create({ data: { name: 'Bob' } }),
   *   prisma.user.create({ data: { name: 'Alice' } }),
   * ])
   * ```
   * 
   * Read more in our [docs](https://www.prisma.io/docs/concepts/components/prisma-client/transactions).
   */
  $transaction<P extends Prisma.PrismaPromise<any>[]>(arg: [...P], options?: { isolationLevel?: Prisma.TransactionIsolationLevel }): $Utils.JsPromise<runtime.Types.Utils.UnwrapTuple<P>>

  $transaction<R>(fn: (prisma: Omit<PrismaClient, runtime.ITXClientDenyList>) => $Utils.JsPromise<R>, options?: { maxWait?: number, timeout?: number, isolationLevel?: Prisma.TransactionIsolationLevel }): $Utils.JsPromise<R>


  $extends: $Extensions.ExtendsHook<"extends", Prisma.TypeMapCb<ClientOptions>, ExtArgs, $Utils.Call<Prisma.TypeMapCb<ClientOptions>, {
    extArgs: ExtArgs
  }>>

      /**
   * `prisma.superAdmin`: Exposes CRUD operations for the **SuperAdmin** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more SuperAdmins
    * const superAdmins = await prisma.superAdmin.findMany()
    * ```
    */
  get superAdmin(): Prisma.SuperAdminDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.company`: Exposes CRUD operations for the **Company** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more Companies
    * const companies = await prisma.company.findMany()
    * ```
    */
  get company(): Prisma.CompanyDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.companyAdminIdentity`: Exposes CRUD operations for the **CompanyAdminIdentity** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more CompanyAdminIdentities
    * const companyAdminIdentities = await prisma.companyAdminIdentity.findMany()
    * ```
    */
  get companyAdminIdentity(): Prisma.CompanyAdminIdentityDelegate<ExtArgs, ClientOptions>;

  /**
   * `prisma.superAdminAuditLog`: Exposes CRUD operations for the **SuperAdminAuditLog** model.
    * Example usage:
    * ```ts
    * // Fetch zero or more SuperAdminAuditLogs
    * const superAdminAuditLogs = await prisma.superAdminAuditLog.findMany()
    * ```
    */
  get superAdminAuditLog(): Prisma.SuperAdminAuditLogDelegate<ExtArgs, ClientOptions>;
}

export namespace Prisma {
  export import DMMF = runtime.DMMF

  export type PrismaPromise<T> = $Public.PrismaPromise<T>

  /**
   * Validator
   */
  export import validator = runtime.Public.validator

  /**
   * Prisma Errors
   */
  export import PrismaClientKnownRequestError = runtime.PrismaClientKnownRequestError
  export import PrismaClientUnknownRequestError = runtime.PrismaClientUnknownRequestError
  export import PrismaClientRustPanicError = runtime.PrismaClientRustPanicError
  export import PrismaClientInitializationError = runtime.PrismaClientInitializationError
  export import PrismaClientValidationError = runtime.PrismaClientValidationError

  /**
   * Re-export of sql-template-tag
   */
  export import sql = runtime.sqltag
  export import empty = runtime.empty
  export import join = runtime.join
  export import raw = runtime.raw
  export import Sql = runtime.Sql



  /**
   * Decimal.js
   */
  export import Decimal = runtime.Decimal

  export type DecimalJsLike = runtime.DecimalJsLike

  /**
   * Metrics
   */
  export type Metrics = runtime.Metrics
  export type Metric<T> = runtime.Metric<T>
  export type MetricHistogram = runtime.MetricHistogram
  export type MetricHistogramBucket = runtime.MetricHistogramBucket

  /**
  * Extensions
  */
  export import Extension = $Extensions.UserArgs
  export import getExtensionContext = runtime.Extensions.getExtensionContext
  export import Args = $Public.Args
  export import Payload = $Public.Payload
  export import Result = $Public.Result
  export import Exact = $Public.Exact

  /**
   * Prisma Client JS version: 6.19.3
   * Query Engine version: c2990dca591cba766e3b7ef5d9e8a84796e47ab7
   */
  export type PrismaVersion = {
    client: string
  }

  export const prismaVersion: PrismaVersion

  /**
   * Utility Types
   */


  export import Bytes = runtime.Bytes
  export import JsonObject = runtime.JsonObject
  export import JsonArray = runtime.JsonArray
  export import JsonValue = runtime.JsonValue
  export import InputJsonObject = runtime.InputJsonObject
  export import InputJsonArray = runtime.InputJsonArray
  export import InputJsonValue = runtime.InputJsonValue

  /**
   * Types of the values used to represent different kinds of `null` values when working with JSON fields.
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  namespace NullTypes {
    /**
    * Type of `Prisma.DbNull`.
    *
    * You cannot use other instances of this class. Please use the `Prisma.DbNull` value.
    *
    * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
    */
    class DbNull {
      private DbNull: never
      private constructor()
    }

    /**
    * Type of `Prisma.JsonNull`.
    *
    * You cannot use other instances of this class. Please use the `Prisma.JsonNull` value.
    *
    * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
    */
    class JsonNull {
      private JsonNull: never
      private constructor()
    }

    /**
    * Type of `Prisma.AnyNull`.
    *
    * You cannot use other instances of this class. Please use the `Prisma.AnyNull` value.
    *
    * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
    */
    class AnyNull {
      private AnyNull: never
      private constructor()
    }
  }

  /**
   * Helper for filtering JSON entries that have `null` on the database (empty on the db)
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  export const DbNull: NullTypes.DbNull

  /**
   * Helper for filtering JSON entries that have JSON `null` values (not empty on the db)
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  export const JsonNull: NullTypes.JsonNull

  /**
   * Helper for filtering JSON entries that are `Prisma.DbNull` or `Prisma.JsonNull`
   *
   * @see https://www.prisma.io/docs/concepts/components/prisma-client/working-with-fields/working-with-json-fields#filtering-on-a-json-field
   */
  export const AnyNull: NullTypes.AnyNull

  type SelectAndInclude = {
    select: any
    include: any
  }

  type SelectAndOmit = {
    select: any
    omit: any
  }

  /**
   * Get the type of the value, that the Promise holds.
   */
  export type PromiseType<T extends PromiseLike<any>> = T extends PromiseLike<infer U> ? U : T;

  /**
   * Get the return type of a function which returns a Promise.
   */
  export type PromiseReturnType<T extends (...args: any) => $Utils.JsPromise<any>> = PromiseType<ReturnType<T>>

  /**
   * From T, pick a set of properties whose keys are in the union K
   */
  type Prisma__Pick<T, K extends keyof T> = {
      [P in K]: T[P];
  };


  export type Enumerable<T> = T | Array<T>;

  export type RequiredKeys<T> = {
    [K in keyof T]-?: {} extends Prisma__Pick<T, K> ? never : K
  }[keyof T]

  export type TruthyKeys<T> = keyof {
    [K in keyof T as T[K] extends false | undefined | null ? never : K]: K
  }

  export type TrueKeys<T> = TruthyKeys<Prisma__Pick<T, RequiredKeys<T>>>

  /**
   * Subset
   * @desc From `T` pick properties that exist in `U`. Simple version of Intersection
   */
  export type Subset<T, U> = {
    [key in keyof T]: key extends keyof U ? T[key] : never;
  };

  /**
   * SelectSubset
   * @desc From `T` pick properties that exist in `U`. Simple version of Intersection.
   * Additionally, it validates, if both select and include are present. If the case, it errors.
   */
  export type SelectSubset<T, U> = {
    [key in keyof T]: key extends keyof U ? T[key] : never
  } &
    (T extends SelectAndInclude
      ? 'Please either choose `select` or `include`.'
      : T extends SelectAndOmit
        ? 'Please either choose `select` or `omit`.'
        : {})

  /**
   * Subset + Intersection
   * @desc From `T` pick properties that exist in `U` and intersect `K`
   */
  export type SubsetIntersection<T, U, K> = {
    [key in keyof T]: key extends keyof U ? T[key] : never
  } &
    K

  type Without<T, U> = { [P in Exclude<keyof T, keyof U>]?: never };

  /**
   * XOR is needed to have a real mutually exclusive union type
   * https://stackoverflow.com/questions/42123407/does-typescript-support-mutually-exclusive-types
   */
  type XOR<T, U> =
    T extends object ?
    U extends object ?
      (Without<T, U> & U) | (Without<U, T> & T)
    : U : T


  /**
   * Is T a Record?
   */
  type IsObject<T extends any> = T extends Array<any>
  ? False
  : T extends Date
  ? False
  : T extends Uint8Array
  ? False
  : T extends BigInt
  ? False
  : T extends object
  ? True
  : False


  /**
   * If it's T[], return T
   */
  export type UnEnumerate<T extends unknown> = T extends Array<infer U> ? U : T

  /**
   * From ts-toolbelt
   */

  type __Either<O extends object, K extends Key> = Omit<O, K> &
    {
      // Merge all but K
      [P in K]: Prisma__Pick<O, P & keyof O> // With K possibilities
    }[K]

  type EitherStrict<O extends object, K extends Key> = Strict<__Either<O, K>>

  type EitherLoose<O extends object, K extends Key> = ComputeRaw<__Either<O, K>>

  type _Either<
    O extends object,
    K extends Key,
    strict extends Boolean
  > = {
    1: EitherStrict<O, K>
    0: EitherLoose<O, K>
  }[strict]

  type Either<
    O extends object,
    K extends Key,
    strict extends Boolean = 1
  > = O extends unknown ? _Either<O, K, strict> : never

  export type Union = any

  type PatchUndefined<O extends object, O1 extends object> = {
    [K in keyof O]: O[K] extends undefined ? At<O1, K> : O[K]
  } & {}

  /** Helper Types for "Merge" **/
  export type IntersectOf<U extends Union> = (
    U extends unknown ? (k: U) => void : never
  ) extends (k: infer I) => void
    ? I
    : never

  export type Overwrite<O extends object, O1 extends object> = {
      [K in keyof O]: K extends keyof O1 ? O1[K] : O[K];
  } & {};

  type _Merge<U extends object> = IntersectOf<Overwrite<U, {
      [K in keyof U]-?: At<U, K>;
  }>>;

  type Key = string | number | symbol;
  type AtBasic<O extends object, K extends Key> = K extends keyof O ? O[K] : never;
  type AtStrict<O extends object, K extends Key> = O[K & keyof O];
  type AtLoose<O extends object, K extends Key> = O extends unknown ? AtStrict<O, K> : never;
  export type At<O extends object, K extends Key, strict extends Boolean = 1> = {
      1: AtStrict<O, K>;
      0: AtLoose<O, K>;
  }[strict];

  export type ComputeRaw<A extends any> = A extends Function ? A : {
    [K in keyof A]: A[K];
  } & {};

  export type OptionalFlat<O> = {
    [K in keyof O]?: O[K];
  } & {};

  type _Record<K extends keyof any, T> = {
    [P in K]: T;
  };

  // cause typescript not to expand types and preserve names
  type NoExpand<T> = T extends unknown ? T : never;

  // this type assumes the passed object is entirely optional
  type AtLeast<O extends object, K extends string> = NoExpand<
    O extends unknown
    ? | (K extends keyof O ? { [P in K]: O[P] } & O : O)
      | {[P in keyof O as P extends K ? P : never]-?: O[P]} & O
    : never>;

  type _Strict<U, _U = U> = U extends unknown ? U & OptionalFlat<_Record<Exclude<Keys<_U>, keyof U>, never>> : never;

  export type Strict<U extends object> = ComputeRaw<_Strict<U>>;
  /** End Helper Types for "Merge" **/

  export type Merge<U extends object> = ComputeRaw<_Merge<Strict<U>>>;

  /**
  A [[Boolean]]
  */
  export type Boolean = True | False

  // /**
  // 1
  // */
  export type True = 1

  /**
  0
  */
  export type False = 0

  export type Not<B extends Boolean> = {
    0: 1
    1: 0
  }[B]

  export type Extends<A1 extends any, A2 extends any> = [A1] extends [never]
    ? 0 // anything `never` is false
    : A1 extends A2
    ? 1
    : 0

  export type Has<U extends Union, U1 extends Union> = Not<
    Extends<Exclude<U1, U>, U1>
  >

  export type Or<B1 extends Boolean, B2 extends Boolean> = {
    0: {
      0: 0
      1: 1
    }
    1: {
      0: 1
      1: 1
    }
  }[B1][B2]

  export type Keys<U extends Union> = U extends unknown ? keyof U : never

  type Cast<A, B> = A extends B ? A : B;

  export const type: unique symbol;



  /**
   * Used by group by
   */

  export type GetScalarType<T, O> = O extends object ? {
    [P in keyof T]: P extends keyof O
      ? O[P]
      : never
  } : never

  type FieldPaths<
    T,
    U = Omit<T, '_avg' | '_sum' | '_count' | '_min' | '_max'>
  > = IsObject<T> extends True ? U : T

  type GetHavingFields<T> = {
    [K in keyof T]: Or<
      Or<Extends<'OR', K>, Extends<'AND', K>>,
      Extends<'NOT', K>
    > extends True
      ? // infer is only needed to not hit TS limit
        // based on the brilliant idea of Pierre-Antoine Mills
        // https://github.com/microsoft/TypeScript/issues/30188#issuecomment-478938437
        T[K] extends infer TK
        ? GetHavingFields<UnEnumerate<TK> extends object ? Merge<UnEnumerate<TK>> : never>
        : never
      : {} extends FieldPaths<T[K]>
      ? never
      : K
  }[keyof T]

  /**
   * Convert tuple to union
   */
  type _TupleToUnion<T> = T extends (infer E)[] ? E : never
  type TupleToUnion<K extends readonly any[]> = _TupleToUnion<K>
  type MaybeTupleToUnion<T> = T extends any[] ? TupleToUnion<T> : T

  /**
   * Like `Pick`, but additionally can also accept an array of keys
   */
  type PickEnumerable<T, K extends Enumerable<keyof T> | keyof T> = Prisma__Pick<T, MaybeTupleToUnion<K>>

  /**
   * Exclude all keys with underscores
   */
  type ExcludeUnderscoreKeys<T extends string> = T extends `_${string}` ? never : T


  export type FieldRef<Model, FieldType> = runtime.FieldRef<Model, FieldType>

  type FieldRefInputType<Model, FieldType> = Model extends never ? never : FieldRef<Model, FieldType>


  export const ModelName: {
    SuperAdmin: 'SuperAdmin',
    Company: 'Company',
    CompanyAdminIdentity: 'CompanyAdminIdentity',
    SuperAdminAuditLog: 'SuperAdminAuditLog'
  };

  export type ModelName = (typeof ModelName)[keyof typeof ModelName]


  export type Datasources = {
    db?: Datasource
  }

  interface TypeMapCb<ClientOptions = {}> extends $Utils.Fn<{extArgs: $Extensions.InternalArgs }, $Utils.Record<string, any>> {
    returns: Prisma.TypeMap<this['params']['extArgs'], ClientOptions extends { omit: infer OmitOptions } ? OmitOptions : {}>
  }

  export type TypeMap<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> = {
    globalOmitOptions: {
      omit: GlobalOmitOptions
    }
    meta: {
      modelProps: "superAdmin" | "company" | "companyAdminIdentity" | "superAdminAuditLog"
      txIsolationLevel: Prisma.TransactionIsolationLevel
    }
    model: {
      SuperAdmin: {
        payload: Prisma.$SuperAdminPayload<ExtArgs>
        fields: Prisma.SuperAdminFieldRefs
        operations: {
          findUnique: {
            args: Prisma.SuperAdminFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.SuperAdminFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>
          }
          findFirst: {
            args: Prisma.SuperAdminFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.SuperAdminFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>
          }
          findMany: {
            args: Prisma.SuperAdminFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>[]
          }
          create: {
            args: Prisma.SuperAdminCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>
          }
          createMany: {
            args: Prisma.SuperAdminCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.SuperAdminCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>[]
          }
          delete: {
            args: Prisma.SuperAdminDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>
          }
          update: {
            args: Prisma.SuperAdminUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>
          }
          deleteMany: {
            args: Prisma.SuperAdminDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.SuperAdminUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.SuperAdminUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>[]
          }
          upsert: {
            args: Prisma.SuperAdminUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminPayload>
          }
          aggregate: {
            args: Prisma.SuperAdminAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateSuperAdmin>
          }
          groupBy: {
            args: Prisma.SuperAdminGroupByArgs<ExtArgs>
            result: $Utils.Optional<SuperAdminGroupByOutputType>[]
          }
          count: {
            args: Prisma.SuperAdminCountArgs<ExtArgs>
            result: $Utils.Optional<SuperAdminCountAggregateOutputType> | number
          }
        }
      }
      Company: {
        payload: Prisma.$CompanyPayload<ExtArgs>
        fields: Prisma.CompanyFieldRefs
        operations: {
          findUnique: {
            args: Prisma.CompanyFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.CompanyFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>
          }
          findFirst: {
            args: Prisma.CompanyFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.CompanyFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>
          }
          findMany: {
            args: Prisma.CompanyFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>[]
          }
          create: {
            args: Prisma.CompanyCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>
          }
          createMany: {
            args: Prisma.CompanyCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.CompanyCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>[]
          }
          delete: {
            args: Prisma.CompanyDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>
          }
          update: {
            args: Prisma.CompanyUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>
          }
          deleteMany: {
            args: Prisma.CompanyDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.CompanyUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.CompanyUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>[]
          }
          upsert: {
            args: Prisma.CompanyUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyPayload>
          }
          aggregate: {
            args: Prisma.CompanyAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateCompany>
          }
          groupBy: {
            args: Prisma.CompanyGroupByArgs<ExtArgs>
            result: $Utils.Optional<CompanyGroupByOutputType>[]
          }
          count: {
            args: Prisma.CompanyCountArgs<ExtArgs>
            result: $Utils.Optional<CompanyCountAggregateOutputType> | number
          }
        }
      }
      CompanyAdminIdentity: {
        payload: Prisma.$CompanyAdminIdentityPayload<ExtArgs>
        fields: Prisma.CompanyAdminIdentityFieldRefs
        operations: {
          findUnique: {
            args: Prisma.CompanyAdminIdentityFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.CompanyAdminIdentityFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>
          }
          findFirst: {
            args: Prisma.CompanyAdminIdentityFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.CompanyAdminIdentityFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>
          }
          findMany: {
            args: Prisma.CompanyAdminIdentityFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>[]
          }
          create: {
            args: Prisma.CompanyAdminIdentityCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>
          }
          createMany: {
            args: Prisma.CompanyAdminIdentityCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.CompanyAdminIdentityCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>[]
          }
          delete: {
            args: Prisma.CompanyAdminIdentityDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>
          }
          update: {
            args: Prisma.CompanyAdminIdentityUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>
          }
          deleteMany: {
            args: Prisma.CompanyAdminIdentityDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.CompanyAdminIdentityUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.CompanyAdminIdentityUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>[]
          }
          upsert: {
            args: Prisma.CompanyAdminIdentityUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$CompanyAdminIdentityPayload>
          }
          aggregate: {
            args: Prisma.CompanyAdminIdentityAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateCompanyAdminIdentity>
          }
          groupBy: {
            args: Prisma.CompanyAdminIdentityGroupByArgs<ExtArgs>
            result: $Utils.Optional<CompanyAdminIdentityGroupByOutputType>[]
          }
          count: {
            args: Prisma.CompanyAdminIdentityCountArgs<ExtArgs>
            result: $Utils.Optional<CompanyAdminIdentityCountAggregateOutputType> | number
          }
        }
      }
      SuperAdminAuditLog: {
        payload: Prisma.$SuperAdminAuditLogPayload<ExtArgs>
        fields: Prisma.SuperAdminAuditLogFieldRefs
        operations: {
          findUnique: {
            args: Prisma.SuperAdminAuditLogFindUniqueArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload> | null
          }
          findUniqueOrThrow: {
            args: Prisma.SuperAdminAuditLogFindUniqueOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>
          }
          findFirst: {
            args: Prisma.SuperAdminAuditLogFindFirstArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload> | null
          }
          findFirstOrThrow: {
            args: Prisma.SuperAdminAuditLogFindFirstOrThrowArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>
          }
          findMany: {
            args: Prisma.SuperAdminAuditLogFindManyArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>[]
          }
          create: {
            args: Prisma.SuperAdminAuditLogCreateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>
          }
          createMany: {
            args: Prisma.SuperAdminAuditLogCreateManyArgs<ExtArgs>
            result: BatchPayload
          }
          createManyAndReturn: {
            args: Prisma.SuperAdminAuditLogCreateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>[]
          }
          delete: {
            args: Prisma.SuperAdminAuditLogDeleteArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>
          }
          update: {
            args: Prisma.SuperAdminAuditLogUpdateArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>
          }
          deleteMany: {
            args: Prisma.SuperAdminAuditLogDeleteManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateMany: {
            args: Prisma.SuperAdminAuditLogUpdateManyArgs<ExtArgs>
            result: BatchPayload
          }
          updateManyAndReturn: {
            args: Prisma.SuperAdminAuditLogUpdateManyAndReturnArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>[]
          }
          upsert: {
            args: Prisma.SuperAdminAuditLogUpsertArgs<ExtArgs>
            result: $Utils.PayloadToResult<Prisma.$SuperAdminAuditLogPayload>
          }
          aggregate: {
            args: Prisma.SuperAdminAuditLogAggregateArgs<ExtArgs>
            result: $Utils.Optional<AggregateSuperAdminAuditLog>
          }
          groupBy: {
            args: Prisma.SuperAdminAuditLogGroupByArgs<ExtArgs>
            result: $Utils.Optional<SuperAdminAuditLogGroupByOutputType>[]
          }
          count: {
            args: Prisma.SuperAdminAuditLogCountArgs<ExtArgs>
            result: $Utils.Optional<SuperAdminAuditLogCountAggregateOutputType> | number
          }
        }
      }
    }
  } & {
    other: {
      payload: any
      operations: {
        $executeRaw: {
          args: [query: TemplateStringsArray | Prisma.Sql, ...values: any[]],
          result: any
        }
        $executeRawUnsafe: {
          args: [query: string, ...values: any[]],
          result: any
        }
        $queryRaw: {
          args: [query: TemplateStringsArray | Prisma.Sql, ...values: any[]],
          result: any
        }
        $queryRawUnsafe: {
          args: [query: string, ...values: any[]],
          result: any
        }
      }
    }
  }
  export const defineExtension: $Extensions.ExtendsHook<"define", Prisma.TypeMapCb, $Extensions.DefaultArgs>
  export type DefaultPrismaClient = PrismaClient
  export type ErrorFormat = 'pretty' | 'colorless' | 'minimal'
  export interface PrismaClientOptions {
    /**
     * Overwrites the datasource url from your schema.prisma file
     */
    datasources?: Datasources
    /**
     * Overwrites the datasource url from your schema.prisma file
     */
    datasourceUrl?: string
    /**
     * @default "colorless"
     */
    errorFormat?: ErrorFormat
    /**
     * @example
     * ```
     * // Shorthand for `emit: 'stdout'`
     * log: ['query', 'info', 'warn', 'error']
     * 
     * // Emit as events only
     * log: [
     *   { emit: 'event', level: 'query' },
     *   { emit: 'event', level: 'info' },
     *   { emit: 'event', level: 'warn' }
     *   { emit: 'event', level: 'error' }
     * ]
     * 
     * / Emit as events and log to stdout
     * og: [
     *  { emit: 'stdout', level: 'query' },
     *  { emit: 'stdout', level: 'info' },
     *  { emit: 'stdout', level: 'warn' }
     *  { emit: 'stdout', level: 'error' }
     * 
     * ```
     * Read more in our [docs](https://www.prisma.io/docs/reference/tools-and-interfaces/prisma-client/logging#the-log-option).
     */
    log?: (LogLevel | LogDefinition)[]
    /**
     * The default values for transactionOptions
     * maxWait ?= 2000
     * timeout ?= 5000
     */
    transactionOptions?: {
      maxWait?: number
      timeout?: number
      isolationLevel?: Prisma.TransactionIsolationLevel
    }
    /**
     * Instance of a Driver Adapter, e.g., like one provided by `@prisma/adapter-planetscale`
     */
    adapter?: runtime.SqlDriverAdapterFactory | null
    /**
     * Global configuration for omitting model fields by default.
     * 
     * @example
     * ```
     * const prisma = new PrismaClient({
     *   omit: {
     *     user: {
     *       password: true
     *     }
     *   }
     * })
     * ```
     */
    omit?: Prisma.GlobalOmitConfig
  }
  export type GlobalOmitConfig = {
    superAdmin?: SuperAdminOmit
    company?: CompanyOmit
    companyAdminIdentity?: CompanyAdminIdentityOmit
    superAdminAuditLog?: SuperAdminAuditLogOmit
  }

  /* Types for Logging */
  export type LogLevel = 'info' | 'query' | 'warn' | 'error'
  export type LogDefinition = {
    level: LogLevel
    emit: 'stdout' | 'event'
  }

  export type CheckIsLogLevel<T> = T extends LogLevel ? T : never;

  export type GetLogType<T> = CheckIsLogLevel<
    T extends LogDefinition ? T['level'] : T
  >;

  export type GetEvents<T extends any[]> = T extends Array<LogLevel | LogDefinition>
    ? GetLogType<T[number]>
    : never;

  export type QueryEvent = {
    timestamp: Date
    query: string
    params: string
    duration: number
    target: string
  }

  export type LogEvent = {
    timestamp: Date
    message: string
    target: string
  }
  /* End Types for Logging */


  export type PrismaAction =
    | 'findUnique'
    | 'findUniqueOrThrow'
    | 'findMany'
    | 'findFirst'
    | 'findFirstOrThrow'
    | 'create'
    | 'createMany'
    | 'createManyAndReturn'
    | 'update'
    | 'updateMany'
    | 'updateManyAndReturn'
    | 'upsert'
    | 'delete'
    | 'deleteMany'
    | 'executeRaw'
    | 'queryRaw'
    | 'aggregate'
    | 'count'
    | 'runCommandRaw'
    | 'findRaw'
    | 'groupBy'

  // tested in getLogLevel.test.ts
  export function getLogLevel(log: Array<LogLevel | LogDefinition>): LogLevel | undefined;

  /**
   * `PrismaClient` proxy available in interactive transactions.
   */
  export type TransactionClient = Omit<Prisma.DefaultPrismaClient, runtime.ITXClientDenyList>

  export type Datasource = {
    url?: string
  }

  /**
   * Count Types
   */


  /**
   * Count Type SuperAdminCountOutputType
   */

  export type SuperAdminCountOutputType = {
    auditLogs: number
  }

  export type SuperAdminCountOutputTypeSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    auditLogs?: boolean | SuperAdminCountOutputTypeCountAuditLogsArgs
  }

  // Custom InputTypes
  /**
   * SuperAdminCountOutputType without action
   */
  export type SuperAdminCountOutputTypeDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminCountOutputType
     */
    select?: SuperAdminCountOutputTypeSelect<ExtArgs> | null
  }

  /**
   * SuperAdminCountOutputType without action
   */
  export type SuperAdminCountOutputTypeCountAuditLogsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SuperAdminAuditLogWhereInput
  }


  /**
   * Count Type CompanyCountOutputType
   */

  export type CompanyCountOutputType = {
    auditLogs: number
    adminAccounts: number
  }

  export type CompanyCountOutputTypeSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    auditLogs?: boolean | CompanyCountOutputTypeCountAuditLogsArgs
    adminAccounts?: boolean | CompanyCountOutputTypeCountAdminAccountsArgs
  }

  // Custom InputTypes
  /**
   * CompanyCountOutputType without action
   */
  export type CompanyCountOutputTypeDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyCountOutputType
     */
    select?: CompanyCountOutputTypeSelect<ExtArgs> | null
  }

  /**
   * CompanyCountOutputType without action
   */
  export type CompanyCountOutputTypeCountAuditLogsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SuperAdminAuditLogWhereInput
  }

  /**
   * CompanyCountOutputType without action
   */
  export type CompanyCountOutputTypeCountAdminAccountsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: CompanyAdminIdentityWhereInput
  }


  /**
   * Models
   */

  /**
   * Model SuperAdmin
   */

  export type AggregateSuperAdmin = {
    _count: SuperAdminCountAggregateOutputType | null
    _min: SuperAdminMinAggregateOutputType | null
    _max: SuperAdminMaxAggregateOutputType | null
  }

  export type SuperAdminMinAggregateOutputType = {
    id: string | null
    email: string | null
    passwordHash: string | null
    name: string | null
    isActive: boolean | null
    createdAt: Date | null
    updatedAt: Date | null
  }

  export type SuperAdminMaxAggregateOutputType = {
    id: string | null
    email: string | null
    passwordHash: string | null
    name: string | null
    isActive: boolean | null
    createdAt: Date | null
    updatedAt: Date | null
  }

  export type SuperAdminCountAggregateOutputType = {
    id: number
    email: number
    passwordHash: number
    name: number
    isActive: number
    createdAt: number
    updatedAt: number
    _all: number
  }


  export type SuperAdminMinAggregateInputType = {
    id?: true
    email?: true
    passwordHash?: true
    name?: true
    isActive?: true
    createdAt?: true
    updatedAt?: true
  }

  export type SuperAdminMaxAggregateInputType = {
    id?: true
    email?: true
    passwordHash?: true
    name?: true
    isActive?: true
    createdAt?: true
    updatedAt?: true
  }

  export type SuperAdminCountAggregateInputType = {
    id?: true
    email?: true
    passwordHash?: true
    name?: true
    isActive?: true
    createdAt?: true
    updatedAt?: true
    _all?: true
  }

  export type SuperAdminAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which SuperAdmin to aggregate.
     */
    where?: SuperAdminWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdmins to fetch.
     */
    orderBy?: SuperAdminOrderByWithRelationInput | SuperAdminOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: SuperAdminWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdmins from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdmins.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned SuperAdmins
    **/
    _count?: true | SuperAdminCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: SuperAdminMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: SuperAdminMaxAggregateInputType
  }

  export type GetSuperAdminAggregateType<T extends SuperAdminAggregateArgs> = {
        [P in keyof T & keyof AggregateSuperAdmin]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateSuperAdmin[P]>
      : GetScalarType<T[P], AggregateSuperAdmin[P]>
  }




  export type SuperAdminGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SuperAdminWhereInput
    orderBy?: SuperAdminOrderByWithAggregationInput | SuperAdminOrderByWithAggregationInput[]
    by: SuperAdminScalarFieldEnum[] | SuperAdminScalarFieldEnum
    having?: SuperAdminScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: SuperAdminCountAggregateInputType | true
    _min?: SuperAdminMinAggregateInputType
    _max?: SuperAdminMaxAggregateInputType
  }

  export type SuperAdminGroupByOutputType = {
    id: string
    email: string
    passwordHash: string
    name: string
    isActive: boolean
    createdAt: Date
    updatedAt: Date
    _count: SuperAdminCountAggregateOutputType | null
    _min: SuperAdminMinAggregateOutputType | null
    _max: SuperAdminMaxAggregateOutputType | null
  }

  type GetSuperAdminGroupByPayload<T extends SuperAdminGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<SuperAdminGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof SuperAdminGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], SuperAdminGroupByOutputType[P]>
            : GetScalarType<T[P], SuperAdminGroupByOutputType[P]>
        }
      >
    >


  export type SuperAdminSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    email?: boolean
    passwordHash?: boolean
    name?: boolean
    isActive?: boolean
    createdAt?: boolean
    updatedAt?: boolean
    auditLogs?: boolean | SuperAdmin$auditLogsArgs<ExtArgs>
    _count?: boolean | SuperAdminCountOutputTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["superAdmin"]>

  export type SuperAdminSelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    email?: boolean
    passwordHash?: boolean
    name?: boolean
    isActive?: boolean
    createdAt?: boolean
    updatedAt?: boolean
  }, ExtArgs["result"]["superAdmin"]>

  export type SuperAdminSelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    email?: boolean
    passwordHash?: boolean
    name?: boolean
    isActive?: boolean
    createdAt?: boolean
    updatedAt?: boolean
  }, ExtArgs["result"]["superAdmin"]>

  export type SuperAdminSelectScalar = {
    id?: boolean
    email?: boolean
    passwordHash?: boolean
    name?: boolean
    isActive?: boolean
    createdAt?: boolean
    updatedAt?: boolean
  }

  export type SuperAdminOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "email" | "passwordHash" | "name" | "isActive" | "createdAt" | "updatedAt", ExtArgs["result"]["superAdmin"]>
  export type SuperAdminInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    auditLogs?: boolean | SuperAdmin$auditLogsArgs<ExtArgs>
    _count?: boolean | SuperAdminCountOutputTypeDefaultArgs<ExtArgs>
  }
  export type SuperAdminIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {}
  export type SuperAdminIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {}

  export type $SuperAdminPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "SuperAdmin"
    objects: {
      auditLogs: Prisma.$SuperAdminAuditLogPayload<ExtArgs>[]
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      email: string
      passwordHash: string
      name: string
      isActive: boolean
      createdAt: Date
      updatedAt: Date
    }, ExtArgs["result"]["superAdmin"]>
    composites: {}
  }

  type SuperAdminGetPayload<S extends boolean | null | undefined | SuperAdminDefaultArgs> = $Result.GetResult<Prisma.$SuperAdminPayload, S>

  type SuperAdminCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<SuperAdminFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: SuperAdminCountAggregateInputType | true
    }

  export interface SuperAdminDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['SuperAdmin'], meta: { name: 'SuperAdmin' } }
    /**
     * Find zero or one SuperAdmin that matches the filter.
     * @param {SuperAdminFindUniqueArgs} args - Arguments to find a SuperAdmin
     * @example
     * // Get one SuperAdmin
     * const superAdmin = await prisma.superAdmin.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends SuperAdminFindUniqueArgs>(args: SelectSubset<T, SuperAdminFindUniqueArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one SuperAdmin that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {SuperAdminFindUniqueOrThrowArgs} args - Arguments to find a SuperAdmin
     * @example
     * // Get one SuperAdmin
     * const superAdmin = await prisma.superAdmin.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends SuperAdminFindUniqueOrThrowArgs>(args: SelectSubset<T, SuperAdminFindUniqueOrThrowArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first SuperAdmin that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminFindFirstArgs} args - Arguments to find a SuperAdmin
     * @example
     * // Get one SuperAdmin
     * const superAdmin = await prisma.superAdmin.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends SuperAdminFindFirstArgs>(args?: SelectSubset<T, SuperAdminFindFirstArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first SuperAdmin that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminFindFirstOrThrowArgs} args - Arguments to find a SuperAdmin
     * @example
     * // Get one SuperAdmin
     * const superAdmin = await prisma.superAdmin.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends SuperAdminFindFirstOrThrowArgs>(args?: SelectSubset<T, SuperAdminFindFirstOrThrowArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more SuperAdmins that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all SuperAdmins
     * const superAdmins = await prisma.superAdmin.findMany()
     * 
     * // Get first 10 SuperAdmins
     * const superAdmins = await prisma.superAdmin.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const superAdminWithIdOnly = await prisma.superAdmin.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends SuperAdminFindManyArgs>(args?: SelectSubset<T, SuperAdminFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a SuperAdmin.
     * @param {SuperAdminCreateArgs} args - Arguments to create a SuperAdmin.
     * @example
     * // Create one SuperAdmin
     * const SuperAdmin = await prisma.superAdmin.create({
     *   data: {
     *     // ... data to create a SuperAdmin
     *   }
     * })
     * 
     */
    create<T extends SuperAdminCreateArgs>(args: SelectSubset<T, SuperAdminCreateArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many SuperAdmins.
     * @param {SuperAdminCreateManyArgs} args - Arguments to create many SuperAdmins.
     * @example
     * // Create many SuperAdmins
     * const superAdmin = await prisma.superAdmin.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends SuperAdminCreateManyArgs>(args?: SelectSubset<T, SuperAdminCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many SuperAdmins and returns the data saved in the database.
     * @param {SuperAdminCreateManyAndReturnArgs} args - Arguments to create many SuperAdmins.
     * @example
     * // Create many SuperAdmins
     * const superAdmin = await prisma.superAdmin.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many SuperAdmins and only return the `id`
     * const superAdminWithIdOnly = await prisma.superAdmin.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends SuperAdminCreateManyAndReturnArgs>(args?: SelectSubset<T, SuperAdminCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a SuperAdmin.
     * @param {SuperAdminDeleteArgs} args - Arguments to delete one SuperAdmin.
     * @example
     * // Delete one SuperAdmin
     * const SuperAdmin = await prisma.superAdmin.delete({
     *   where: {
     *     // ... filter to delete one SuperAdmin
     *   }
     * })
     * 
     */
    delete<T extends SuperAdminDeleteArgs>(args: SelectSubset<T, SuperAdminDeleteArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one SuperAdmin.
     * @param {SuperAdminUpdateArgs} args - Arguments to update one SuperAdmin.
     * @example
     * // Update one SuperAdmin
     * const superAdmin = await prisma.superAdmin.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends SuperAdminUpdateArgs>(args: SelectSubset<T, SuperAdminUpdateArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more SuperAdmins.
     * @param {SuperAdminDeleteManyArgs} args - Arguments to filter SuperAdmins to delete.
     * @example
     * // Delete a few SuperAdmins
     * const { count } = await prisma.superAdmin.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends SuperAdminDeleteManyArgs>(args?: SelectSubset<T, SuperAdminDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more SuperAdmins.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many SuperAdmins
     * const superAdmin = await prisma.superAdmin.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends SuperAdminUpdateManyArgs>(args: SelectSubset<T, SuperAdminUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more SuperAdmins and returns the data updated in the database.
     * @param {SuperAdminUpdateManyAndReturnArgs} args - Arguments to update many SuperAdmins.
     * @example
     * // Update many SuperAdmins
     * const superAdmin = await prisma.superAdmin.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more SuperAdmins and only return the `id`
     * const superAdminWithIdOnly = await prisma.superAdmin.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends SuperAdminUpdateManyAndReturnArgs>(args: SelectSubset<T, SuperAdminUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one SuperAdmin.
     * @param {SuperAdminUpsertArgs} args - Arguments to update or create a SuperAdmin.
     * @example
     * // Update or create a SuperAdmin
     * const superAdmin = await prisma.superAdmin.upsert({
     *   create: {
     *     // ... data to create a SuperAdmin
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the SuperAdmin we want to update
     *   }
     * })
     */
    upsert<T extends SuperAdminUpsertArgs>(args: SelectSubset<T, SuperAdminUpsertArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of SuperAdmins.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminCountArgs} args - Arguments to filter SuperAdmins to count.
     * @example
     * // Count the number of SuperAdmins
     * const count = await prisma.superAdmin.count({
     *   where: {
     *     // ... the filter for the SuperAdmins we want to count
     *   }
     * })
    **/
    count<T extends SuperAdminCountArgs>(
      args?: Subset<T, SuperAdminCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], SuperAdminCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a SuperAdmin.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends SuperAdminAggregateArgs>(args: Subset<T, SuperAdminAggregateArgs>): Prisma.PrismaPromise<GetSuperAdminAggregateType<T>>

    /**
     * Group by SuperAdmin.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends SuperAdminGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: SuperAdminGroupByArgs['orderBy'] }
        : { orderBy?: SuperAdminGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, SuperAdminGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetSuperAdminGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the SuperAdmin model
   */
  readonly fields: SuperAdminFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for SuperAdmin.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__SuperAdminClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    auditLogs<T extends SuperAdmin$auditLogsArgs<ExtArgs> = {}>(args?: Subset<T, SuperAdmin$auditLogsArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the SuperAdmin model
   */
  interface SuperAdminFieldRefs {
    readonly id: FieldRef<"SuperAdmin", 'String'>
    readonly email: FieldRef<"SuperAdmin", 'String'>
    readonly passwordHash: FieldRef<"SuperAdmin", 'String'>
    readonly name: FieldRef<"SuperAdmin", 'String'>
    readonly isActive: FieldRef<"SuperAdmin", 'Boolean'>
    readonly createdAt: FieldRef<"SuperAdmin", 'DateTime'>
    readonly updatedAt: FieldRef<"SuperAdmin", 'DateTime'>
  }
    

  // Custom InputTypes
  /**
   * SuperAdmin findUnique
   */
  export type SuperAdminFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdmin to fetch.
     */
    where: SuperAdminWhereUniqueInput
  }

  /**
   * SuperAdmin findUniqueOrThrow
   */
  export type SuperAdminFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdmin to fetch.
     */
    where: SuperAdminWhereUniqueInput
  }

  /**
   * SuperAdmin findFirst
   */
  export type SuperAdminFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdmin to fetch.
     */
    where?: SuperAdminWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdmins to fetch.
     */
    orderBy?: SuperAdminOrderByWithRelationInput | SuperAdminOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for SuperAdmins.
     */
    cursor?: SuperAdminWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdmins from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdmins.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of SuperAdmins.
     */
    distinct?: SuperAdminScalarFieldEnum | SuperAdminScalarFieldEnum[]
  }

  /**
   * SuperAdmin findFirstOrThrow
   */
  export type SuperAdminFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdmin to fetch.
     */
    where?: SuperAdminWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdmins to fetch.
     */
    orderBy?: SuperAdminOrderByWithRelationInput | SuperAdminOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for SuperAdmins.
     */
    cursor?: SuperAdminWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdmins from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdmins.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of SuperAdmins.
     */
    distinct?: SuperAdminScalarFieldEnum | SuperAdminScalarFieldEnum[]
  }

  /**
   * SuperAdmin findMany
   */
  export type SuperAdminFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdmins to fetch.
     */
    where?: SuperAdminWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdmins to fetch.
     */
    orderBy?: SuperAdminOrderByWithRelationInput | SuperAdminOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing SuperAdmins.
     */
    cursor?: SuperAdminWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdmins from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdmins.
     */
    skip?: number
    distinct?: SuperAdminScalarFieldEnum | SuperAdminScalarFieldEnum[]
  }

  /**
   * SuperAdmin create
   */
  export type SuperAdminCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * The data needed to create a SuperAdmin.
     */
    data: XOR<SuperAdminCreateInput, SuperAdminUncheckedCreateInput>
  }

  /**
   * SuperAdmin createMany
   */
  export type SuperAdminCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many SuperAdmins.
     */
    data: SuperAdminCreateManyInput | SuperAdminCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * SuperAdmin createManyAndReturn
   */
  export type SuperAdminCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * The data used to create many SuperAdmins.
     */
    data: SuperAdminCreateManyInput | SuperAdminCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * SuperAdmin update
   */
  export type SuperAdminUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * The data needed to update a SuperAdmin.
     */
    data: XOR<SuperAdminUpdateInput, SuperAdminUncheckedUpdateInput>
    /**
     * Choose, which SuperAdmin to update.
     */
    where: SuperAdminWhereUniqueInput
  }

  /**
   * SuperAdmin updateMany
   */
  export type SuperAdminUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update SuperAdmins.
     */
    data: XOR<SuperAdminUpdateManyMutationInput, SuperAdminUncheckedUpdateManyInput>
    /**
     * Filter which SuperAdmins to update
     */
    where?: SuperAdminWhereInput
    /**
     * Limit how many SuperAdmins to update.
     */
    limit?: number
  }

  /**
   * SuperAdmin updateManyAndReturn
   */
  export type SuperAdminUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * The data used to update SuperAdmins.
     */
    data: XOR<SuperAdminUpdateManyMutationInput, SuperAdminUncheckedUpdateManyInput>
    /**
     * Filter which SuperAdmins to update
     */
    where?: SuperAdminWhereInput
    /**
     * Limit how many SuperAdmins to update.
     */
    limit?: number
  }

  /**
   * SuperAdmin upsert
   */
  export type SuperAdminUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * The filter to search for the SuperAdmin to update in case it exists.
     */
    where: SuperAdminWhereUniqueInput
    /**
     * In case the SuperAdmin found by the `where` argument doesn't exist, create a new SuperAdmin with this data.
     */
    create: XOR<SuperAdminCreateInput, SuperAdminUncheckedCreateInput>
    /**
     * In case the SuperAdmin was found with the provided `where` argument, update it with this data.
     */
    update: XOR<SuperAdminUpdateInput, SuperAdminUncheckedUpdateInput>
  }

  /**
   * SuperAdmin delete
   */
  export type SuperAdminDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
    /**
     * Filter which SuperAdmin to delete.
     */
    where: SuperAdminWhereUniqueInput
  }

  /**
   * SuperAdmin deleteMany
   */
  export type SuperAdminDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which SuperAdmins to delete
     */
    where?: SuperAdminWhereInput
    /**
     * Limit how many SuperAdmins to delete.
     */
    limit?: number
  }

  /**
   * SuperAdmin.auditLogs
   */
  export type SuperAdmin$auditLogsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    where?: SuperAdminAuditLogWhereInput
    orderBy?: SuperAdminAuditLogOrderByWithRelationInput | SuperAdminAuditLogOrderByWithRelationInput[]
    cursor?: SuperAdminAuditLogWhereUniqueInput
    take?: number
    skip?: number
    distinct?: SuperAdminAuditLogScalarFieldEnum | SuperAdminAuditLogScalarFieldEnum[]
  }

  /**
   * SuperAdmin without action
   */
  export type SuperAdminDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdmin
     */
    select?: SuperAdminSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdmin
     */
    omit?: SuperAdminOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminInclude<ExtArgs> | null
  }


  /**
   * Model Company
   */

  export type AggregateCompany = {
    _count: CompanyCountAggregateOutputType | null
    _avg: CompanyAvgAggregateOutputType | null
    _sum: CompanySumAggregateOutputType | null
    _min: CompanyMinAggregateOutputType | null
    _max: CompanyMaxAggregateOutputType | null
  }

  export type CompanyAvgAggregateOutputType = {
    maxAdmins: number | null
    maxJobs: number | null
  }

  export type CompanySumAggregateOutputType = {
    maxAdmins: number | null
    maxJobs: number | null
  }

  export type CompanyMinAggregateOutputType = {
    id: string | null
    name: string | null
    slug: string | null
    logoUrl: string | null
    status: $Enums.CompanyStatus | null
    dbName: string | null
    databaseUrl: string | null
    primaryAdminEmail: string | null
    plan: string | null
    maxAdmins: number | null
    maxJobs: number | null
    createdAt: Date | null
    updatedAt: Date | null
  }

  export type CompanyMaxAggregateOutputType = {
    id: string | null
    name: string | null
    slug: string | null
    logoUrl: string | null
    status: $Enums.CompanyStatus | null
    dbName: string | null
    databaseUrl: string | null
    primaryAdminEmail: string | null
    plan: string | null
    maxAdmins: number | null
    maxJobs: number | null
    createdAt: Date | null
    updatedAt: Date | null
  }

  export type CompanyCountAggregateOutputType = {
    id: number
    name: number
    slug: number
    logoUrl: number
    status: number
    dbName: number
    databaseUrl: number
    primaryAdminEmail: number
    plan: number
    maxAdmins: number
    maxJobs: number
    createdAt: number
    updatedAt: number
    _all: number
  }


  export type CompanyAvgAggregateInputType = {
    maxAdmins?: true
    maxJobs?: true
  }

  export type CompanySumAggregateInputType = {
    maxAdmins?: true
    maxJobs?: true
  }

  export type CompanyMinAggregateInputType = {
    id?: true
    name?: true
    slug?: true
    logoUrl?: true
    status?: true
    dbName?: true
    databaseUrl?: true
    primaryAdminEmail?: true
    plan?: true
    maxAdmins?: true
    maxJobs?: true
    createdAt?: true
    updatedAt?: true
  }

  export type CompanyMaxAggregateInputType = {
    id?: true
    name?: true
    slug?: true
    logoUrl?: true
    status?: true
    dbName?: true
    databaseUrl?: true
    primaryAdminEmail?: true
    plan?: true
    maxAdmins?: true
    maxJobs?: true
    createdAt?: true
    updatedAt?: true
  }

  export type CompanyCountAggregateInputType = {
    id?: true
    name?: true
    slug?: true
    logoUrl?: true
    status?: true
    dbName?: true
    databaseUrl?: true
    primaryAdminEmail?: true
    plan?: true
    maxAdmins?: true
    maxJobs?: true
    createdAt?: true
    updatedAt?: true
    _all?: true
  }

  export type CompanyAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which Company to aggregate.
     */
    where?: CompanyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Companies to fetch.
     */
    orderBy?: CompanyOrderByWithRelationInput | CompanyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: CompanyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Companies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Companies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned Companies
    **/
    _count?: true | CompanyCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to average
    **/
    _avg?: CompanyAvgAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to sum
    **/
    _sum?: CompanySumAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: CompanyMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: CompanyMaxAggregateInputType
  }

  export type GetCompanyAggregateType<T extends CompanyAggregateArgs> = {
        [P in keyof T & keyof AggregateCompany]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateCompany[P]>
      : GetScalarType<T[P], AggregateCompany[P]>
  }




  export type CompanyGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: CompanyWhereInput
    orderBy?: CompanyOrderByWithAggregationInput | CompanyOrderByWithAggregationInput[]
    by: CompanyScalarFieldEnum[] | CompanyScalarFieldEnum
    having?: CompanyScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: CompanyCountAggregateInputType | true
    _avg?: CompanyAvgAggregateInputType
    _sum?: CompanySumAggregateInputType
    _min?: CompanyMinAggregateInputType
    _max?: CompanyMaxAggregateInputType
  }

  export type CompanyGroupByOutputType = {
    id: string
    name: string
    slug: string
    logoUrl: string | null
    status: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan: string
    maxAdmins: number
    maxJobs: number
    createdAt: Date
    updatedAt: Date
    _count: CompanyCountAggregateOutputType | null
    _avg: CompanyAvgAggregateOutputType | null
    _sum: CompanySumAggregateOutputType | null
    _min: CompanyMinAggregateOutputType | null
    _max: CompanyMaxAggregateOutputType | null
  }

  type GetCompanyGroupByPayload<T extends CompanyGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<CompanyGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof CompanyGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], CompanyGroupByOutputType[P]>
            : GetScalarType<T[P], CompanyGroupByOutputType[P]>
        }
      >
    >


  export type CompanySelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    name?: boolean
    slug?: boolean
    logoUrl?: boolean
    status?: boolean
    dbName?: boolean
    databaseUrl?: boolean
    primaryAdminEmail?: boolean
    plan?: boolean
    maxAdmins?: boolean
    maxJobs?: boolean
    createdAt?: boolean
    updatedAt?: boolean
    auditLogs?: boolean | Company$auditLogsArgs<ExtArgs>
    adminAccounts?: boolean | Company$adminAccountsArgs<ExtArgs>
    _count?: boolean | CompanyCountOutputTypeDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["company"]>

  export type CompanySelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    name?: boolean
    slug?: boolean
    logoUrl?: boolean
    status?: boolean
    dbName?: boolean
    databaseUrl?: boolean
    primaryAdminEmail?: boolean
    plan?: boolean
    maxAdmins?: boolean
    maxJobs?: boolean
    createdAt?: boolean
    updatedAt?: boolean
  }, ExtArgs["result"]["company"]>

  export type CompanySelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    name?: boolean
    slug?: boolean
    logoUrl?: boolean
    status?: boolean
    dbName?: boolean
    databaseUrl?: boolean
    primaryAdminEmail?: boolean
    plan?: boolean
    maxAdmins?: boolean
    maxJobs?: boolean
    createdAt?: boolean
    updatedAt?: boolean
  }, ExtArgs["result"]["company"]>

  export type CompanySelectScalar = {
    id?: boolean
    name?: boolean
    slug?: boolean
    logoUrl?: boolean
    status?: boolean
    dbName?: boolean
    databaseUrl?: boolean
    primaryAdminEmail?: boolean
    plan?: boolean
    maxAdmins?: boolean
    maxJobs?: boolean
    createdAt?: boolean
    updatedAt?: boolean
  }

  export type CompanyOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "name" | "slug" | "logoUrl" | "status" | "dbName" | "databaseUrl" | "primaryAdminEmail" | "plan" | "maxAdmins" | "maxJobs" | "createdAt" | "updatedAt", ExtArgs["result"]["company"]>
  export type CompanyInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    auditLogs?: boolean | Company$auditLogsArgs<ExtArgs>
    adminAccounts?: boolean | Company$adminAccountsArgs<ExtArgs>
    _count?: boolean | CompanyCountOutputTypeDefaultArgs<ExtArgs>
  }
  export type CompanyIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {}
  export type CompanyIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {}

  export type $CompanyPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "Company"
    objects: {
      auditLogs: Prisma.$SuperAdminAuditLogPayload<ExtArgs>[]
      adminAccounts: Prisma.$CompanyAdminIdentityPayload<ExtArgs>[]
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      name: string
      slug: string
      logoUrl: string | null
      status: $Enums.CompanyStatus
      dbName: string
      databaseUrl: string
      primaryAdminEmail: string
      plan: string
      maxAdmins: number
      maxJobs: number
      createdAt: Date
      updatedAt: Date
    }, ExtArgs["result"]["company"]>
    composites: {}
  }

  type CompanyGetPayload<S extends boolean | null | undefined | CompanyDefaultArgs> = $Result.GetResult<Prisma.$CompanyPayload, S>

  type CompanyCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<CompanyFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: CompanyCountAggregateInputType | true
    }

  export interface CompanyDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['Company'], meta: { name: 'Company' } }
    /**
     * Find zero or one Company that matches the filter.
     * @param {CompanyFindUniqueArgs} args - Arguments to find a Company
     * @example
     * // Get one Company
     * const company = await prisma.company.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends CompanyFindUniqueArgs>(args: SelectSubset<T, CompanyFindUniqueArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one Company that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {CompanyFindUniqueOrThrowArgs} args - Arguments to find a Company
     * @example
     * // Get one Company
     * const company = await prisma.company.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends CompanyFindUniqueOrThrowArgs>(args: SelectSubset<T, CompanyFindUniqueOrThrowArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first Company that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyFindFirstArgs} args - Arguments to find a Company
     * @example
     * // Get one Company
     * const company = await prisma.company.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends CompanyFindFirstArgs>(args?: SelectSubset<T, CompanyFindFirstArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first Company that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyFindFirstOrThrowArgs} args - Arguments to find a Company
     * @example
     * // Get one Company
     * const company = await prisma.company.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends CompanyFindFirstOrThrowArgs>(args?: SelectSubset<T, CompanyFindFirstOrThrowArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more Companies that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all Companies
     * const companies = await prisma.company.findMany()
     * 
     * // Get first 10 Companies
     * const companies = await prisma.company.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const companyWithIdOnly = await prisma.company.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends CompanyFindManyArgs>(args?: SelectSubset<T, CompanyFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a Company.
     * @param {CompanyCreateArgs} args - Arguments to create a Company.
     * @example
     * // Create one Company
     * const Company = await prisma.company.create({
     *   data: {
     *     // ... data to create a Company
     *   }
     * })
     * 
     */
    create<T extends CompanyCreateArgs>(args: SelectSubset<T, CompanyCreateArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many Companies.
     * @param {CompanyCreateManyArgs} args - Arguments to create many Companies.
     * @example
     * // Create many Companies
     * const company = await prisma.company.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends CompanyCreateManyArgs>(args?: SelectSubset<T, CompanyCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many Companies and returns the data saved in the database.
     * @param {CompanyCreateManyAndReturnArgs} args - Arguments to create many Companies.
     * @example
     * // Create many Companies
     * const company = await prisma.company.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many Companies and only return the `id`
     * const companyWithIdOnly = await prisma.company.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends CompanyCreateManyAndReturnArgs>(args?: SelectSubset<T, CompanyCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a Company.
     * @param {CompanyDeleteArgs} args - Arguments to delete one Company.
     * @example
     * // Delete one Company
     * const Company = await prisma.company.delete({
     *   where: {
     *     // ... filter to delete one Company
     *   }
     * })
     * 
     */
    delete<T extends CompanyDeleteArgs>(args: SelectSubset<T, CompanyDeleteArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one Company.
     * @param {CompanyUpdateArgs} args - Arguments to update one Company.
     * @example
     * // Update one Company
     * const company = await prisma.company.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends CompanyUpdateArgs>(args: SelectSubset<T, CompanyUpdateArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more Companies.
     * @param {CompanyDeleteManyArgs} args - Arguments to filter Companies to delete.
     * @example
     * // Delete a few Companies
     * const { count } = await prisma.company.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends CompanyDeleteManyArgs>(args?: SelectSubset<T, CompanyDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more Companies.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many Companies
     * const company = await prisma.company.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends CompanyUpdateManyArgs>(args: SelectSubset<T, CompanyUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more Companies and returns the data updated in the database.
     * @param {CompanyUpdateManyAndReturnArgs} args - Arguments to update many Companies.
     * @example
     * // Update many Companies
     * const company = await prisma.company.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more Companies and only return the `id`
     * const companyWithIdOnly = await prisma.company.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends CompanyUpdateManyAndReturnArgs>(args: SelectSubset<T, CompanyUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one Company.
     * @param {CompanyUpsertArgs} args - Arguments to update or create a Company.
     * @example
     * // Update or create a Company
     * const company = await prisma.company.upsert({
     *   create: {
     *     // ... data to create a Company
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the Company we want to update
     *   }
     * })
     */
    upsert<T extends CompanyUpsertArgs>(args: SelectSubset<T, CompanyUpsertArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of Companies.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyCountArgs} args - Arguments to filter Companies to count.
     * @example
     * // Count the number of Companies
     * const count = await prisma.company.count({
     *   where: {
     *     // ... the filter for the Companies we want to count
     *   }
     * })
    **/
    count<T extends CompanyCountArgs>(
      args?: Subset<T, CompanyCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], CompanyCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a Company.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends CompanyAggregateArgs>(args: Subset<T, CompanyAggregateArgs>): Prisma.PrismaPromise<GetCompanyAggregateType<T>>

    /**
     * Group by Company.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends CompanyGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: CompanyGroupByArgs['orderBy'] }
        : { orderBy?: CompanyGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, CompanyGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetCompanyGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the Company model
   */
  readonly fields: CompanyFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for Company.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__CompanyClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    auditLogs<T extends Company$auditLogsArgs<ExtArgs> = {}>(args?: Subset<T, Company$auditLogsArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    adminAccounts<T extends Company$adminAccountsArgs<ExtArgs> = {}>(args?: Subset<T, Company$adminAccountsArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "findMany", GlobalOmitOptions> | Null>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the Company model
   */
  interface CompanyFieldRefs {
    readonly id: FieldRef<"Company", 'String'>
    readonly name: FieldRef<"Company", 'String'>
    readonly slug: FieldRef<"Company", 'String'>
    readonly logoUrl: FieldRef<"Company", 'String'>
    readonly status: FieldRef<"Company", 'CompanyStatus'>
    readonly dbName: FieldRef<"Company", 'String'>
    readonly databaseUrl: FieldRef<"Company", 'String'>
    readonly primaryAdminEmail: FieldRef<"Company", 'String'>
    readonly plan: FieldRef<"Company", 'String'>
    readonly maxAdmins: FieldRef<"Company", 'Int'>
    readonly maxJobs: FieldRef<"Company", 'Int'>
    readonly createdAt: FieldRef<"Company", 'DateTime'>
    readonly updatedAt: FieldRef<"Company", 'DateTime'>
  }
    

  // Custom InputTypes
  /**
   * Company findUnique
   */
  export type CompanyFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * Filter, which Company to fetch.
     */
    where: CompanyWhereUniqueInput
  }

  /**
   * Company findUniqueOrThrow
   */
  export type CompanyFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * Filter, which Company to fetch.
     */
    where: CompanyWhereUniqueInput
  }

  /**
   * Company findFirst
   */
  export type CompanyFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * Filter, which Company to fetch.
     */
    where?: CompanyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Companies to fetch.
     */
    orderBy?: CompanyOrderByWithRelationInput | CompanyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for Companies.
     */
    cursor?: CompanyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Companies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Companies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of Companies.
     */
    distinct?: CompanyScalarFieldEnum | CompanyScalarFieldEnum[]
  }

  /**
   * Company findFirstOrThrow
   */
  export type CompanyFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * Filter, which Company to fetch.
     */
    where?: CompanyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Companies to fetch.
     */
    orderBy?: CompanyOrderByWithRelationInput | CompanyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for Companies.
     */
    cursor?: CompanyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Companies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Companies.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of Companies.
     */
    distinct?: CompanyScalarFieldEnum | CompanyScalarFieldEnum[]
  }

  /**
   * Company findMany
   */
  export type CompanyFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * Filter, which Companies to fetch.
     */
    where?: CompanyWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of Companies to fetch.
     */
    orderBy?: CompanyOrderByWithRelationInput | CompanyOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing Companies.
     */
    cursor?: CompanyWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` Companies from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` Companies.
     */
    skip?: number
    distinct?: CompanyScalarFieldEnum | CompanyScalarFieldEnum[]
  }

  /**
   * Company create
   */
  export type CompanyCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * The data needed to create a Company.
     */
    data: XOR<CompanyCreateInput, CompanyUncheckedCreateInput>
  }

  /**
   * Company createMany
   */
  export type CompanyCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many Companies.
     */
    data: CompanyCreateManyInput | CompanyCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * Company createManyAndReturn
   */
  export type CompanyCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * The data used to create many Companies.
     */
    data: CompanyCreateManyInput | CompanyCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * Company update
   */
  export type CompanyUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * The data needed to update a Company.
     */
    data: XOR<CompanyUpdateInput, CompanyUncheckedUpdateInput>
    /**
     * Choose, which Company to update.
     */
    where: CompanyWhereUniqueInput
  }

  /**
   * Company updateMany
   */
  export type CompanyUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update Companies.
     */
    data: XOR<CompanyUpdateManyMutationInput, CompanyUncheckedUpdateManyInput>
    /**
     * Filter which Companies to update
     */
    where?: CompanyWhereInput
    /**
     * Limit how many Companies to update.
     */
    limit?: number
  }

  /**
   * Company updateManyAndReturn
   */
  export type CompanyUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * The data used to update Companies.
     */
    data: XOR<CompanyUpdateManyMutationInput, CompanyUncheckedUpdateManyInput>
    /**
     * Filter which Companies to update
     */
    where?: CompanyWhereInput
    /**
     * Limit how many Companies to update.
     */
    limit?: number
  }

  /**
   * Company upsert
   */
  export type CompanyUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * The filter to search for the Company to update in case it exists.
     */
    where: CompanyWhereUniqueInput
    /**
     * In case the Company found by the `where` argument doesn't exist, create a new Company with this data.
     */
    create: XOR<CompanyCreateInput, CompanyUncheckedCreateInput>
    /**
     * In case the Company was found with the provided `where` argument, update it with this data.
     */
    update: XOR<CompanyUpdateInput, CompanyUncheckedUpdateInput>
  }

  /**
   * Company delete
   */
  export type CompanyDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    /**
     * Filter which Company to delete.
     */
    where: CompanyWhereUniqueInput
  }

  /**
   * Company deleteMany
   */
  export type CompanyDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which Companies to delete
     */
    where?: CompanyWhereInput
    /**
     * Limit how many Companies to delete.
     */
    limit?: number
  }

  /**
   * Company.auditLogs
   */
  export type Company$auditLogsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    where?: SuperAdminAuditLogWhereInput
    orderBy?: SuperAdminAuditLogOrderByWithRelationInput | SuperAdminAuditLogOrderByWithRelationInput[]
    cursor?: SuperAdminAuditLogWhereUniqueInput
    take?: number
    skip?: number
    distinct?: SuperAdminAuditLogScalarFieldEnum | SuperAdminAuditLogScalarFieldEnum[]
  }

  /**
   * Company.adminAccounts
   */
  export type Company$adminAccountsArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    where?: CompanyAdminIdentityWhereInput
    orderBy?: CompanyAdminIdentityOrderByWithRelationInput | CompanyAdminIdentityOrderByWithRelationInput[]
    cursor?: CompanyAdminIdentityWhereUniqueInput
    take?: number
    skip?: number
    distinct?: CompanyAdminIdentityScalarFieldEnum | CompanyAdminIdentityScalarFieldEnum[]
  }

  /**
   * Company without action
   */
  export type CompanyDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
  }


  /**
   * Model CompanyAdminIdentity
   */

  export type AggregateCompanyAdminIdentity = {
    _count: CompanyAdminIdentityCountAggregateOutputType | null
    _min: CompanyAdminIdentityMinAggregateOutputType | null
    _max: CompanyAdminIdentityMaxAggregateOutputType | null
  }

  export type CompanyAdminIdentityMinAggregateOutputType = {
    id: string | null
    companyId: string | null
    email: string | null
    createdAt: Date | null
  }

  export type CompanyAdminIdentityMaxAggregateOutputType = {
    id: string | null
    companyId: string | null
    email: string | null
    createdAt: Date | null
  }

  export type CompanyAdminIdentityCountAggregateOutputType = {
    id: number
    companyId: number
    email: number
    createdAt: number
    _all: number
  }


  export type CompanyAdminIdentityMinAggregateInputType = {
    id?: true
    companyId?: true
    email?: true
    createdAt?: true
  }

  export type CompanyAdminIdentityMaxAggregateInputType = {
    id?: true
    companyId?: true
    email?: true
    createdAt?: true
  }

  export type CompanyAdminIdentityCountAggregateInputType = {
    id?: true
    companyId?: true
    email?: true
    createdAt?: true
    _all?: true
  }

  export type CompanyAdminIdentityAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which CompanyAdminIdentity to aggregate.
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of CompanyAdminIdentities to fetch.
     */
    orderBy?: CompanyAdminIdentityOrderByWithRelationInput | CompanyAdminIdentityOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: CompanyAdminIdentityWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` CompanyAdminIdentities from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` CompanyAdminIdentities.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned CompanyAdminIdentities
    **/
    _count?: true | CompanyAdminIdentityCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: CompanyAdminIdentityMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: CompanyAdminIdentityMaxAggregateInputType
  }

  export type GetCompanyAdminIdentityAggregateType<T extends CompanyAdminIdentityAggregateArgs> = {
        [P in keyof T & keyof AggregateCompanyAdminIdentity]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateCompanyAdminIdentity[P]>
      : GetScalarType<T[P], AggregateCompanyAdminIdentity[P]>
  }




  export type CompanyAdminIdentityGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: CompanyAdminIdentityWhereInput
    orderBy?: CompanyAdminIdentityOrderByWithAggregationInput | CompanyAdminIdentityOrderByWithAggregationInput[]
    by: CompanyAdminIdentityScalarFieldEnum[] | CompanyAdminIdentityScalarFieldEnum
    having?: CompanyAdminIdentityScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: CompanyAdminIdentityCountAggregateInputType | true
    _min?: CompanyAdminIdentityMinAggregateInputType
    _max?: CompanyAdminIdentityMaxAggregateInputType
  }

  export type CompanyAdminIdentityGroupByOutputType = {
    id: string
    companyId: string
    email: string
    createdAt: Date
    _count: CompanyAdminIdentityCountAggregateOutputType | null
    _min: CompanyAdminIdentityMinAggregateOutputType | null
    _max: CompanyAdminIdentityMaxAggregateOutputType | null
  }

  type GetCompanyAdminIdentityGroupByPayload<T extends CompanyAdminIdentityGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<CompanyAdminIdentityGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof CompanyAdminIdentityGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], CompanyAdminIdentityGroupByOutputType[P]>
            : GetScalarType<T[P], CompanyAdminIdentityGroupByOutputType[P]>
        }
      >
    >


  export type CompanyAdminIdentitySelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    companyId?: boolean
    email?: boolean
    createdAt?: boolean
    company?: boolean | CompanyDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["companyAdminIdentity"]>

  export type CompanyAdminIdentitySelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    companyId?: boolean
    email?: boolean
    createdAt?: boolean
    company?: boolean | CompanyDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["companyAdminIdentity"]>

  export type CompanyAdminIdentitySelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    companyId?: boolean
    email?: boolean
    createdAt?: boolean
    company?: boolean | CompanyDefaultArgs<ExtArgs>
  }, ExtArgs["result"]["companyAdminIdentity"]>

  export type CompanyAdminIdentitySelectScalar = {
    id?: boolean
    companyId?: boolean
    email?: boolean
    createdAt?: boolean
  }

  export type CompanyAdminIdentityOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "companyId" | "email" | "createdAt", ExtArgs["result"]["companyAdminIdentity"]>
  export type CompanyAdminIdentityInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    company?: boolean | CompanyDefaultArgs<ExtArgs>
  }
  export type CompanyAdminIdentityIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    company?: boolean | CompanyDefaultArgs<ExtArgs>
  }
  export type CompanyAdminIdentityIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    company?: boolean | CompanyDefaultArgs<ExtArgs>
  }

  export type $CompanyAdminIdentityPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "CompanyAdminIdentity"
    objects: {
      company: Prisma.$CompanyPayload<ExtArgs>
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      companyId: string
      email: string
      createdAt: Date
    }, ExtArgs["result"]["companyAdminIdentity"]>
    composites: {}
  }

  type CompanyAdminIdentityGetPayload<S extends boolean | null | undefined | CompanyAdminIdentityDefaultArgs> = $Result.GetResult<Prisma.$CompanyAdminIdentityPayload, S>

  type CompanyAdminIdentityCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<CompanyAdminIdentityFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: CompanyAdminIdentityCountAggregateInputType | true
    }

  export interface CompanyAdminIdentityDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['CompanyAdminIdentity'], meta: { name: 'CompanyAdminIdentity' } }
    /**
     * Find zero or one CompanyAdminIdentity that matches the filter.
     * @param {CompanyAdminIdentityFindUniqueArgs} args - Arguments to find a CompanyAdminIdentity
     * @example
     * // Get one CompanyAdminIdentity
     * const companyAdminIdentity = await prisma.companyAdminIdentity.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends CompanyAdminIdentityFindUniqueArgs>(args: SelectSubset<T, CompanyAdminIdentityFindUniqueArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one CompanyAdminIdentity that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {CompanyAdminIdentityFindUniqueOrThrowArgs} args - Arguments to find a CompanyAdminIdentity
     * @example
     * // Get one CompanyAdminIdentity
     * const companyAdminIdentity = await prisma.companyAdminIdentity.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends CompanyAdminIdentityFindUniqueOrThrowArgs>(args: SelectSubset<T, CompanyAdminIdentityFindUniqueOrThrowArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first CompanyAdminIdentity that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityFindFirstArgs} args - Arguments to find a CompanyAdminIdentity
     * @example
     * // Get one CompanyAdminIdentity
     * const companyAdminIdentity = await prisma.companyAdminIdentity.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends CompanyAdminIdentityFindFirstArgs>(args?: SelectSubset<T, CompanyAdminIdentityFindFirstArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first CompanyAdminIdentity that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityFindFirstOrThrowArgs} args - Arguments to find a CompanyAdminIdentity
     * @example
     * // Get one CompanyAdminIdentity
     * const companyAdminIdentity = await prisma.companyAdminIdentity.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends CompanyAdminIdentityFindFirstOrThrowArgs>(args?: SelectSubset<T, CompanyAdminIdentityFindFirstOrThrowArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more CompanyAdminIdentities that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all CompanyAdminIdentities
     * const companyAdminIdentities = await prisma.companyAdminIdentity.findMany()
     * 
     * // Get first 10 CompanyAdminIdentities
     * const companyAdminIdentities = await prisma.companyAdminIdentity.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const companyAdminIdentityWithIdOnly = await prisma.companyAdminIdentity.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends CompanyAdminIdentityFindManyArgs>(args?: SelectSubset<T, CompanyAdminIdentityFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a CompanyAdminIdentity.
     * @param {CompanyAdminIdentityCreateArgs} args - Arguments to create a CompanyAdminIdentity.
     * @example
     * // Create one CompanyAdminIdentity
     * const CompanyAdminIdentity = await prisma.companyAdminIdentity.create({
     *   data: {
     *     // ... data to create a CompanyAdminIdentity
     *   }
     * })
     * 
     */
    create<T extends CompanyAdminIdentityCreateArgs>(args: SelectSubset<T, CompanyAdminIdentityCreateArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many CompanyAdminIdentities.
     * @param {CompanyAdminIdentityCreateManyArgs} args - Arguments to create many CompanyAdminIdentities.
     * @example
     * // Create many CompanyAdminIdentities
     * const companyAdminIdentity = await prisma.companyAdminIdentity.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends CompanyAdminIdentityCreateManyArgs>(args?: SelectSubset<T, CompanyAdminIdentityCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many CompanyAdminIdentities and returns the data saved in the database.
     * @param {CompanyAdminIdentityCreateManyAndReturnArgs} args - Arguments to create many CompanyAdminIdentities.
     * @example
     * // Create many CompanyAdminIdentities
     * const companyAdminIdentity = await prisma.companyAdminIdentity.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many CompanyAdminIdentities and only return the `id`
     * const companyAdminIdentityWithIdOnly = await prisma.companyAdminIdentity.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends CompanyAdminIdentityCreateManyAndReturnArgs>(args?: SelectSubset<T, CompanyAdminIdentityCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a CompanyAdminIdentity.
     * @param {CompanyAdminIdentityDeleteArgs} args - Arguments to delete one CompanyAdminIdentity.
     * @example
     * // Delete one CompanyAdminIdentity
     * const CompanyAdminIdentity = await prisma.companyAdminIdentity.delete({
     *   where: {
     *     // ... filter to delete one CompanyAdminIdentity
     *   }
     * })
     * 
     */
    delete<T extends CompanyAdminIdentityDeleteArgs>(args: SelectSubset<T, CompanyAdminIdentityDeleteArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one CompanyAdminIdentity.
     * @param {CompanyAdminIdentityUpdateArgs} args - Arguments to update one CompanyAdminIdentity.
     * @example
     * // Update one CompanyAdminIdentity
     * const companyAdminIdentity = await prisma.companyAdminIdentity.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends CompanyAdminIdentityUpdateArgs>(args: SelectSubset<T, CompanyAdminIdentityUpdateArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more CompanyAdminIdentities.
     * @param {CompanyAdminIdentityDeleteManyArgs} args - Arguments to filter CompanyAdminIdentities to delete.
     * @example
     * // Delete a few CompanyAdminIdentities
     * const { count } = await prisma.companyAdminIdentity.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends CompanyAdminIdentityDeleteManyArgs>(args?: SelectSubset<T, CompanyAdminIdentityDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more CompanyAdminIdentities.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many CompanyAdminIdentities
     * const companyAdminIdentity = await prisma.companyAdminIdentity.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends CompanyAdminIdentityUpdateManyArgs>(args: SelectSubset<T, CompanyAdminIdentityUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more CompanyAdminIdentities and returns the data updated in the database.
     * @param {CompanyAdminIdentityUpdateManyAndReturnArgs} args - Arguments to update many CompanyAdminIdentities.
     * @example
     * // Update many CompanyAdminIdentities
     * const companyAdminIdentity = await prisma.companyAdminIdentity.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more CompanyAdminIdentities and only return the `id`
     * const companyAdminIdentityWithIdOnly = await prisma.companyAdminIdentity.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends CompanyAdminIdentityUpdateManyAndReturnArgs>(args: SelectSubset<T, CompanyAdminIdentityUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one CompanyAdminIdentity.
     * @param {CompanyAdminIdentityUpsertArgs} args - Arguments to update or create a CompanyAdminIdentity.
     * @example
     * // Update or create a CompanyAdminIdentity
     * const companyAdminIdentity = await prisma.companyAdminIdentity.upsert({
     *   create: {
     *     // ... data to create a CompanyAdminIdentity
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the CompanyAdminIdentity we want to update
     *   }
     * })
     */
    upsert<T extends CompanyAdminIdentityUpsertArgs>(args: SelectSubset<T, CompanyAdminIdentityUpsertArgs<ExtArgs>>): Prisma__CompanyAdminIdentityClient<$Result.GetResult<Prisma.$CompanyAdminIdentityPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of CompanyAdminIdentities.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityCountArgs} args - Arguments to filter CompanyAdminIdentities to count.
     * @example
     * // Count the number of CompanyAdminIdentities
     * const count = await prisma.companyAdminIdentity.count({
     *   where: {
     *     // ... the filter for the CompanyAdminIdentities we want to count
     *   }
     * })
    **/
    count<T extends CompanyAdminIdentityCountArgs>(
      args?: Subset<T, CompanyAdminIdentityCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], CompanyAdminIdentityCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a CompanyAdminIdentity.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends CompanyAdminIdentityAggregateArgs>(args: Subset<T, CompanyAdminIdentityAggregateArgs>): Prisma.PrismaPromise<GetCompanyAdminIdentityAggregateType<T>>

    /**
     * Group by CompanyAdminIdentity.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {CompanyAdminIdentityGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends CompanyAdminIdentityGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: CompanyAdminIdentityGroupByArgs['orderBy'] }
        : { orderBy?: CompanyAdminIdentityGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, CompanyAdminIdentityGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetCompanyAdminIdentityGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the CompanyAdminIdentity model
   */
  readonly fields: CompanyAdminIdentityFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for CompanyAdminIdentity.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__CompanyAdminIdentityClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    company<T extends CompanyDefaultArgs<ExtArgs> = {}>(args?: Subset<T, CompanyDefaultArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the CompanyAdminIdentity model
   */
  interface CompanyAdminIdentityFieldRefs {
    readonly id: FieldRef<"CompanyAdminIdentity", 'String'>
    readonly companyId: FieldRef<"CompanyAdminIdentity", 'String'>
    readonly email: FieldRef<"CompanyAdminIdentity", 'String'>
    readonly createdAt: FieldRef<"CompanyAdminIdentity", 'DateTime'>
  }
    

  // Custom InputTypes
  /**
   * CompanyAdminIdentity findUnique
   */
  export type CompanyAdminIdentityFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * Filter, which CompanyAdminIdentity to fetch.
     */
    where: CompanyAdminIdentityWhereUniqueInput
  }

  /**
   * CompanyAdminIdentity findUniqueOrThrow
   */
  export type CompanyAdminIdentityFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * Filter, which CompanyAdminIdentity to fetch.
     */
    where: CompanyAdminIdentityWhereUniqueInput
  }

  /**
   * CompanyAdminIdentity findFirst
   */
  export type CompanyAdminIdentityFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * Filter, which CompanyAdminIdentity to fetch.
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of CompanyAdminIdentities to fetch.
     */
    orderBy?: CompanyAdminIdentityOrderByWithRelationInput | CompanyAdminIdentityOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for CompanyAdminIdentities.
     */
    cursor?: CompanyAdminIdentityWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` CompanyAdminIdentities from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` CompanyAdminIdentities.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of CompanyAdminIdentities.
     */
    distinct?: CompanyAdminIdentityScalarFieldEnum | CompanyAdminIdentityScalarFieldEnum[]
  }

  /**
   * CompanyAdminIdentity findFirstOrThrow
   */
  export type CompanyAdminIdentityFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * Filter, which CompanyAdminIdentity to fetch.
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of CompanyAdminIdentities to fetch.
     */
    orderBy?: CompanyAdminIdentityOrderByWithRelationInput | CompanyAdminIdentityOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for CompanyAdminIdentities.
     */
    cursor?: CompanyAdminIdentityWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` CompanyAdminIdentities from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` CompanyAdminIdentities.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of CompanyAdminIdentities.
     */
    distinct?: CompanyAdminIdentityScalarFieldEnum | CompanyAdminIdentityScalarFieldEnum[]
  }

  /**
   * CompanyAdminIdentity findMany
   */
  export type CompanyAdminIdentityFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * Filter, which CompanyAdminIdentities to fetch.
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of CompanyAdminIdentities to fetch.
     */
    orderBy?: CompanyAdminIdentityOrderByWithRelationInput | CompanyAdminIdentityOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing CompanyAdminIdentities.
     */
    cursor?: CompanyAdminIdentityWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` CompanyAdminIdentities from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` CompanyAdminIdentities.
     */
    skip?: number
    distinct?: CompanyAdminIdentityScalarFieldEnum | CompanyAdminIdentityScalarFieldEnum[]
  }

  /**
   * CompanyAdminIdentity create
   */
  export type CompanyAdminIdentityCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * The data needed to create a CompanyAdminIdentity.
     */
    data: XOR<CompanyAdminIdentityCreateInput, CompanyAdminIdentityUncheckedCreateInput>
  }

  /**
   * CompanyAdminIdentity createMany
   */
  export type CompanyAdminIdentityCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many CompanyAdminIdentities.
     */
    data: CompanyAdminIdentityCreateManyInput | CompanyAdminIdentityCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * CompanyAdminIdentity createManyAndReturn
   */
  export type CompanyAdminIdentityCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * The data used to create many CompanyAdminIdentities.
     */
    data: CompanyAdminIdentityCreateManyInput | CompanyAdminIdentityCreateManyInput[]
    skipDuplicates?: boolean
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityIncludeCreateManyAndReturn<ExtArgs> | null
  }

  /**
   * CompanyAdminIdentity update
   */
  export type CompanyAdminIdentityUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * The data needed to update a CompanyAdminIdentity.
     */
    data: XOR<CompanyAdminIdentityUpdateInput, CompanyAdminIdentityUncheckedUpdateInput>
    /**
     * Choose, which CompanyAdminIdentity to update.
     */
    where: CompanyAdminIdentityWhereUniqueInput
  }

  /**
   * CompanyAdminIdentity updateMany
   */
  export type CompanyAdminIdentityUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update CompanyAdminIdentities.
     */
    data: XOR<CompanyAdminIdentityUpdateManyMutationInput, CompanyAdminIdentityUncheckedUpdateManyInput>
    /**
     * Filter which CompanyAdminIdentities to update
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * Limit how many CompanyAdminIdentities to update.
     */
    limit?: number
  }

  /**
   * CompanyAdminIdentity updateManyAndReturn
   */
  export type CompanyAdminIdentityUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * The data used to update CompanyAdminIdentities.
     */
    data: XOR<CompanyAdminIdentityUpdateManyMutationInput, CompanyAdminIdentityUncheckedUpdateManyInput>
    /**
     * Filter which CompanyAdminIdentities to update
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * Limit how many CompanyAdminIdentities to update.
     */
    limit?: number
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityIncludeUpdateManyAndReturn<ExtArgs> | null
  }

  /**
   * CompanyAdminIdentity upsert
   */
  export type CompanyAdminIdentityUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * The filter to search for the CompanyAdminIdentity to update in case it exists.
     */
    where: CompanyAdminIdentityWhereUniqueInput
    /**
     * In case the CompanyAdminIdentity found by the `where` argument doesn't exist, create a new CompanyAdminIdentity with this data.
     */
    create: XOR<CompanyAdminIdentityCreateInput, CompanyAdminIdentityUncheckedCreateInput>
    /**
     * In case the CompanyAdminIdentity was found with the provided `where` argument, update it with this data.
     */
    update: XOR<CompanyAdminIdentityUpdateInput, CompanyAdminIdentityUncheckedUpdateInput>
  }

  /**
   * CompanyAdminIdentity delete
   */
  export type CompanyAdminIdentityDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
    /**
     * Filter which CompanyAdminIdentity to delete.
     */
    where: CompanyAdminIdentityWhereUniqueInput
  }

  /**
   * CompanyAdminIdentity deleteMany
   */
  export type CompanyAdminIdentityDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which CompanyAdminIdentities to delete
     */
    where?: CompanyAdminIdentityWhereInput
    /**
     * Limit how many CompanyAdminIdentities to delete.
     */
    limit?: number
  }

  /**
   * CompanyAdminIdentity without action
   */
  export type CompanyAdminIdentityDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the CompanyAdminIdentity
     */
    select?: CompanyAdminIdentitySelect<ExtArgs> | null
    /**
     * Omit specific fields from the CompanyAdminIdentity
     */
    omit?: CompanyAdminIdentityOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyAdminIdentityInclude<ExtArgs> | null
  }


  /**
   * Model SuperAdminAuditLog
   */

  export type AggregateSuperAdminAuditLog = {
    _count: SuperAdminAuditLogCountAggregateOutputType | null
    _min: SuperAdminAuditLogMinAggregateOutputType | null
    _max: SuperAdminAuditLogMaxAggregateOutputType | null
  }

  export type SuperAdminAuditLogMinAggregateOutputType = {
    id: string | null
    superAdminId: string | null
    companyId: string | null
    action: string | null
    createdAt: Date | null
  }

  export type SuperAdminAuditLogMaxAggregateOutputType = {
    id: string | null
    superAdminId: string | null
    companyId: string | null
    action: string | null
    createdAt: Date | null
  }

  export type SuperAdminAuditLogCountAggregateOutputType = {
    id: number
    superAdminId: number
    companyId: number
    action: number
    metadata: number
    createdAt: number
    _all: number
  }


  export type SuperAdminAuditLogMinAggregateInputType = {
    id?: true
    superAdminId?: true
    companyId?: true
    action?: true
    createdAt?: true
  }

  export type SuperAdminAuditLogMaxAggregateInputType = {
    id?: true
    superAdminId?: true
    companyId?: true
    action?: true
    createdAt?: true
  }

  export type SuperAdminAuditLogCountAggregateInputType = {
    id?: true
    superAdminId?: true
    companyId?: true
    action?: true
    metadata?: true
    createdAt?: true
    _all?: true
  }

  export type SuperAdminAuditLogAggregateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which SuperAdminAuditLog to aggregate.
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdminAuditLogs to fetch.
     */
    orderBy?: SuperAdminAuditLogOrderByWithRelationInput | SuperAdminAuditLogOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the start position
     */
    cursor?: SuperAdminAuditLogWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdminAuditLogs from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdminAuditLogs.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Count returned SuperAdminAuditLogs
    **/
    _count?: true | SuperAdminAuditLogCountAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the minimum value
    **/
    _min?: SuperAdminAuditLogMinAggregateInputType
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/aggregations Aggregation Docs}
     * 
     * Select which fields to find the maximum value
    **/
    _max?: SuperAdminAuditLogMaxAggregateInputType
  }

  export type GetSuperAdminAuditLogAggregateType<T extends SuperAdminAuditLogAggregateArgs> = {
        [P in keyof T & keyof AggregateSuperAdminAuditLog]: P extends '_count' | 'count'
      ? T[P] extends true
        ? number
        : GetScalarType<T[P], AggregateSuperAdminAuditLog[P]>
      : GetScalarType<T[P], AggregateSuperAdminAuditLog[P]>
  }




  export type SuperAdminAuditLogGroupByArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    where?: SuperAdminAuditLogWhereInput
    orderBy?: SuperAdminAuditLogOrderByWithAggregationInput | SuperAdminAuditLogOrderByWithAggregationInput[]
    by: SuperAdminAuditLogScalarFieldEnum[] | SuperAdminAuditLogScalarFieldEnum
    having?: SuperAdminAuditLogScalarWhereWithAggregatesInput
    take?: number
    skip?: number
    _count?: SuperAdminAuditLogCountAggregateInputType | true
    _min?: SuperAdminAuditLogMinAggregateInputType
    _max?: SuperAdminAuditLogMaxAggregateInputType
  }

  export type SuperAdminAuditLogGroupByOutputType = {
    id: string
    superAdminId: string
    companyId: string | null
    action: string
    metadata: JsonValue | null
    createdAt: Date
    _count: SuperAdminAuditLogCountAggregateOutputType | null
    _min: SuperAdminAuditLogMinAggregateOutputType | null
    _max: SuperAdminAuditLogMaxAggregateOutputType | null
  }

  type GetSuperAdminAuditLogGroupByPayload<T extends SuperAdminAuditLogGroupByArgs> = Prisma.PrismaPromise<
    Array<
      PickEnumerable<SuperAdminAuditLogGroupByOutputType, T['by']> &
        {
          [P in ((keyof T) & (keyof SuperAdminAuditLogGroupByOutputType))]: P extends '_count'
            ? T[P] extends boolean
              ? number
              : GetScalarType<T[P], SuperAdminAuditLogGroupByOutputType[P]>
            : GetScalarType<T[P], SuperAdminAuditLogGroupByOutputType[P]>
        }
      >
    >


  export type SuperAdminAuditLogSelect<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    superAdminId?: boolean
    companyId?: boolean
    action?: boolean
    metadata?: boolean
    createdAt?: boolean
    superAdmin?: boolean | SuperAdminDefaultArgs<ExtArgs>
    company?: boolean | SuperAdminAuditLog$companyArgs<ExtArgs>
  }, ExtArgs["result"]["superAdminAuditLog"]>

  export type SuperAdminAuditLogSelectCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    superAdminId?: boolean
    companyId?: boolean
    action?: boolean
    metadata?: boolean
    createdAt?: boolean
    superAdmin?: boolean | SuperAdminDefaultArgs<ExtArgs>
    company?: boolean | SuperAdminAuditLog$companyArgs<ExtArgs>
  }, ExtArgs["result"]["superAdminAuditLog"]>

  export type SuperAdminAuditLogSelectUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetSelect<{
    id?: boolean
    superAdminId?: boolean
    companyId?: boolean
    action?: boolean
    metadata?: boolean
    createdAt?: boolean
    superAdmin?: boolean | SuperAdminDefaultArgs<ExtArgs>
    company?: boolean | SuperAdminAuditLog$companyArgs<ExtArgs>
  }, ExtArgs["result"]["superAdminAuditLog"]>

  export type SuperAdminAuditLogSelectScalar = {
    id?: boolean
    superAdminId?: boolean
    companyId?: boolean
    action?: boolean
    metadata?: boolean
    createdAt?: boolean
  }

  export type SuperAdminAuditLogOmit<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = $Extensions.GetOmit<"id" | "superAdminId" | "companyId" | "action" | "metadata" | "createdAt", ExtArgs["result"]["superAdminAuditLog"]>
  export type SuperAdminAuditLogInclude<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    superAdmin?: boolean | SuperAdminDefaultArgs<ExtArgs>
    company?: boolean | SuperAdminAuditLog$companyArgs<ExtArgs>
  }
  export type SuperAdminAuditLogIncludeCreateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    superAdmin?: boolean | SuperAdminDefaultArgs<ExtArgs>
    company?: boolean | SuperAdminAuditLog$companyArgs<ExtArgs>
  }
  export type SuperAdminAuditLogIncludeUpdateManyAndReturn<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    superAdmin?: boolean | SuperAdminDefaultArgs<ExtArgs>
    company?: boolean | SuperAdminAuditLog$companyArgs<ExtArgs>
  }

  export type $SuperAdminAuditLogPayload<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    name: "SuperAdminAuditLog"
    objects: {
      superAdmin: Prisma.$SuperAdminPayload<ExtArgs>
      company: Prisma.$CompanyPayload<ExtArgs> | null
    }
    scalars: $Extensions.GetPayloadResult<{
      id: string
      superAdminId: string
      companyId: string | null
      action: string
      metadata: Prisma.JsonValue | null
      createdAt: Date
    }, ExtArgs["result"]["superAdminAuditLog"]>
    composites: {}
  }

  type SuperAdminAuditLogGetPayload<S extends boolean | null | undefined | SuperAdminAuditLogDefaultArgs> = $Result.GetResult<Prisma.$SuperAdminAuditLogPayload, S>

  type SuperAdminAuditLogCountArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> =
    Omit<SuperAdminAuditLogFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
      select?: SuperAdminAuditLogCountAggregateInputType | true
    }

  export interface SuperAdminAuditLogDelegate<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: { types: Prisma.TypeMap<ExtArgs>['model']['SuperAdminAuditLog'], meta: { name: 'SuperAdminAuditLog' } }
    /**
     * Find zero or one SuperAdminAuditLog that matches the filter.
     * @param {SuperAdminAuditLogFindUniqueArgs} args - Arguments to find a SuperAdminAuditLog
     * @example
     * // Get one SuperAdminAuditLog
     * const superAdminAuditLog = await prisma.superAdminAuditLog.findUnique({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUnique<T extends SuperAdminAuditLogFindUniqueArgs>(args: SelectSubset<T, SuperAdminAuditLogFindUniqueArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find one SuperAdminAuditLog that matches the filter or throw an error with `error.code='P2025'`
     * if no matches were found.
     * @param {SuperAdminAuditLogFindUniqueOrThrowArgs} args - Arguments to find a SuperAdminAuditLog
     * @example
     * // Get one SuperAdminAuditLog
     * const superAdminAuditLog = await prisma.superAdminAuditLog.findUniqueOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findUniqueOrThrow<T extends SuperAdminAuditLogFindUniqueOrThrowArgs>(args: SelectSubset<T, SuperAdminAuditLogFindUniqueOrThrowArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first SuperAdminAuditLog that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogFindFirstArgs} args - Arguments to find a SuperAdminAuditLog
     * @example
     * // Get one SuperAdminAuditLog
     * const superAdminAuditLog = await prisma.superAdminAuditLog.findFirst({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirst<T extends SuperAdminAuditLogFindFirstArgs>(args?: SelectSubset<T, SuperAdminAuditLogFindFirstArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>

    /**
     * Find the first SuperAdminAuditLog that matches the filter or
     * throw `PrismaKnownClientError` with `P2025` code if no matches were found.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogFindFirstOrThrowArgs} args - Arguments to find a SuperAdminAuditLog
     * @example
     * // Get one SuperAdminAuditLog
     * const superAdminAuditLog = await prisma.superAdminAuditLog.findFirstOrThrow({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     */
    findFirstOrThrow<T extends SuperAdminAuditLogFindFirstOrThrowArgs>(args?: SelectSubset<T, SuperAdminAuditLogFindFirstOrThrowArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Find zero or more SuperAdminAuditLogs that matches the filter.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogFindManyArgs} args - Arguments to filter and select certain fields only.
     * @example
     * // Get all SuperAdminAuditLogs
     * const superAdminAuditLogs = await prisma.superAdminAuditLog.findMany()
     * 
     * // Get first 10 SuperAdminAuditLogs
     * const superAdminAuditLogs = await prisma.superAdminAuditLog.findMany({ take: 10 })
     * 
     * // Only select the `id`
     * const superAdminAuditLogWithIdOnly = await prisma.superAdminAuditLog.findMany({ select: { id: true } })
     * 
     */
    findMany<T extends SuperAdminAuditLogFindManyArgs>(args?: SelectSubset<T, SuperAdminAuditLogFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>

    /**
     * Create a SuperAdminAuditLog.
     * @param {SuperAdminAuditLogCreateArgs} args - Arguments to create a SuperAdminAuditLog.
     * @example
     * // Create one SuperAdminAuditLog
     * const SuperAdminAuditLog = await prisma.superAdminAuditLog.create({
     *   data: {
     *     // ... data to create a SuperAdminAuditLog
     *   }
     * })
     * 
     */
    create<T extends SuperAdminAuditLogCreateArgs>(args: SelectSubset<T, SuperAdminAuditLogCreateArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Create many SuperAdminAuditLogs.
     * @param {SuperAdminAuditLogCreateManyArgs} args - Arguments to create many SuperAdminAuditLogs.
     * @example
     * // Create many SuperAdminAuditLogs
     * const superAdminAuditLog = await prisma.superAdminAuditLog.createMany({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     *     
     */
    createMany<T extends SuperAdminAuditLogCreateManyArgs>(args?: SelectSubset<T, SuperAdminAuditLogCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Create many SuperAdminAuditLogs and returns the data saved in the database.
     * @param {SuperAdminAuditLogCreateManyAndReturnArgs} args - Arguments to create many SuperAdminAuditLogs.
     * @example
     * // Create many SuperAdminAuditLogs
     * const superAdminAuditLog = await prisma.superAdminAuditLog.createManyAndReturn({
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Create many SuperAdminAuditLogs and only return the `id`
     * const superAdminAuditLogWithIdOnly = await prisma.superAdminAuditLog.createManyAndReturn({
     *   select: { id: true },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    createManyAndReturn<T extends SuperAdminAuditLogCreateManyAndReturnArgs>(args?: SelectSubset<T, SuperAdminAuditLogCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>

    /**
     * Delete a SuperAdminAuditLog.
     * @param {SuperAdminAuditLogDeleteArgs} args - Arguments to delete one SuperAdminAuditLog.
     * @example
     * // Delete one SuperAdminAuditLog
     * const SuperAdminAuditLog = await prisma.superAdminAuditLog.delete({
     *   where: {
     *     // ... filter to delete one SuperAdminAuditLog
     *   }
     * })
     * 
     */
    delete<T extends SuperAdminAuditLogDeleteArgs>(args: SelectSubset<T, SuperAdminAuditLogDeleteArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Update one SuperAdminAuditLog.
     * @param {SuperAdminAuditLogUpdateArgs} args - Arguments to update one SuperAdminAuditLog.
     * @example
     * // Update one SuperAdminAuditLog
     * const superAdminAuditLog = await prisma.superAdminAuditLog.update({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    update<T extends SuperAdminAuditLogUpdateArgs>(args: SelectSubset<T, SuperAdminAuditLogUpdateArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>

    /**
     * Delete zero or more SuperAdminAuditLogs.
     * @param {SuperAdminAuditLogDeleteManyArgs} args - Arguments to filter SuperAdminAuditLogs to delete.
     * @example
     * // Delete a few SuperAdminAuditLogs
     * const { count } = await prisma.superAdminAuditLog.deleteMany({
     *   where: {
     *     // ... provide filter here
     *   }
     * })
     * 
     */
    deleteMany<T extends SuperAdminAuditLogDeleteManyArgs>(args?: SelectSubset<T, SuperAdminAuditLogDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more SuperAdminAuditLogs.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogUpdateManyArgs} args - Arguments to update one or more rows.
     * @example
     * // Update many SuperAdminAuditLogs
     * const superAdminAuditLog = await prisma.superAdminAuditLog.updateMany({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: {
     *     // ... provide data here
     *   }
     * })
     * 
     */
    updateMany<T extends SuperAdminAuditLogUpdateManyArgs>(args: SelectSubset<T, SuperAdminAuditLogUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<BatchPayload>

    /**
     * Update zero or more SuperAdminAuditLogs and returns the data updated in the database.
     * @param {SuperAdminAuditLogUpdateManyAndReturnArgs} args - Arguments to update many SuperAdminAuditLogs.
     * @example
     * // Update many SuperAdminAuditLogs
     * const superAdminAuditLog = await prisma.superAdminAuditLog.updateManyAndReturn({
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * 
     * // Update zero or more SuperAdminAuditLogs and only return the `id`
     * const superAdminAuditLogWithIdOnly = await prisma.superAdminAuditLog.updateManyAndReturn({
     *   select: { id: true },
     *   where: {
     *     // ... provide filter here
     *   },
     *   data: [
     *     // ... provide data here
     *   ]
     * })
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * 
     */
    updateManyAndReturn<T extends SuperAdminAuditLogUpdateManyAndReturnArgs>(args: SelectSubset<T, SuperAdminAuditLogUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>

    /**
     * Create or update one SuperAdminAuditLog.
     * @param {SuperAdminAuditLogUpsertArgs} args - Arguments to update or create a SuperAdminAuditLog.
     * @example
     * // Update or create a SuperAdminAuditLog
     * const superAdminAuditLog = await prisma.superAdminAuditLog.upsert({
     *   create: {
     *     // ... data to create a SuperAdminAuditLog
     *   },
     *   update: {
     *     // ... in case it already exists, update
     *   },
     *   where: {
     *     // ... the filter for the SuperAdminAuditLog we want to update
     *   }
     * })
     */
    upsert<T extends SuperAdminAuditLogUpsertArgs>(args: SelectSubset<T, SuperAdminAuditLogUpsertArgs<ExtArgs>>): Prisma__SuperAdminAuditLogClient<$Result.GetResult<Prisma.$SuperAdminAuditLogPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>


    /**
     * Count the number of SuperAdminAuditLogs.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogCountArgs} args - Arguments to filter SuperAdminAuditLogs to count.
     * @example
     * // Count the number of SuperAdminAuditLogs
     * const count = await prisma.superAdminAuditLog.count({
     *   where: {
     *     // ... the filter for the SuperAdminAuditLogs we want to count
     *   }
     * })
    **/
    count<T extends SuperAdminAuditLogCountArgs>(
      args?: Subset<T, SuperAdminAuditLogCountArgs>,
    ): Prisma.PrismaPromise<
      T extends $Utils.Record<'select', any>
        ? T['select'] extends true
          ? number
          : GetScalarType<T['select'], SuperAdminAuditLogCountAggregateOutputType>
        : number
    >

    /**
     * Allows you to perform aggregations operations on a SuperAdminAuditLog.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogAggregateArgs} args - Select which aggregations you would like to apply and on what fields.
     * @example
     * // Ordered by age ascending
     * // Where email contains prisma.io
     * // Limited to the 10 users
     * const aggregations = await prisma.user.aggregate({
     *   _avg: {
     *     age: true,
     *   },
     *   where: {
     *     email: {
     *       contains: "prisma.io",
     *     },
     *   },
     *   orderBy: {
     *     age: "asc",
     *   },
     *   take: 10,
     * })
    **/
    aggregate<T extends SuperAdminAuditLogAggregateArgs>(args: Subset<T, SuperAdminAuditLogAggregateArgs>): Prisma.PrismaPromise<GetSuperAdminAuditLogAggregateType<T>>

    /**
     * Group by SuperAdminAuditLog.
     * Note, that providing `undefined` is treated as the value not being there.
     * Read more here: https://pris.ly/d/null-undefined
     * @param {SuperAdminAuditLogGroupByArgs} args - Group by arguments.
     * @example
     * // Group by city, order by createdAt, get count
     * const result = await prisma.user.groupBy({
     *   by: ['city', 'createdAt'],
     *   orderBy: {
     *     createdAt: true
     *   },
     *   _count: {
     *     _all: true
     *   },
     * })
     * 
    **/
    groupBy<
      T extends SuperAdminAuditLogGroupByArgs,
      HasSelectOrTake extends Or<
        Extends<'skip', Keys<T>>,
        Extends<'take', Keys<T>>
      >,
      OrderByArg extends True extends HasSelectOrTake
        ? { orderBy: SuperAdminAuditLogGroupByArgs['orderBy'] }
        : { orderBy?: SuperAdminAuditLogGroupByArgs['orderBy'] },
      OrderFields extends ExcludeUnderscoreKeys<Keys<MaybeTupleToUnion<T['orderBy']>>>,
      ByFields extends MaybeTupleToUnion<T['by']>,
      ByValid extends Has<ByFields, OrderFields>,
      HavingFields extends GetHavingFields<T['having']>,
      HavingValid extends Has<ByFields, HavingFields>,
      ByEmpty extends T['by'] extends never[] ? True : False,
      InputErrors extends ByEmpty extends True
      ? `Error: "by" must not be empty.`
      : HavingValid extends False
      ? {
          [P in HavingFields]: P extends ByFields
            ? never
            : P extends string
            ? `Error: Field "${P}" used in "having" needs to be provided in "by".`
            : [
                Error,
                'Field ',
                P,
                ` in "having" needs to be provided in "by"`,
              ]
        }[HavingFields]
      : 'take' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "take", you also need to provide "orderBy"'
      : 'skip' extends Keys<T>
      ? 'orderBy' extends Keys<T>
        ? ByValid extends True
          ? {}
          : {
              [P in OrderFields]: P extends ByFields
                ? never
                : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
            }[OrderFields]
        : 'Error: If you provide "skip", you also need to provide "orderBy"'
      : ByValid extends True
      ? {}
      : {
          [P in OrderFields]: P extends ByFields
            ? never
            : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`
        }[OrderFields]
    >(args: SubsetIntersection<T, SuperAdminAuditLogGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetSuperAdminAuditLogGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>
  /**
   * Fields of the SuperAdminAuditLog model
   */
  readonly fields: SuperAdminAuditLogFieldRefs;
  }

  /**
   * The delegate class that acts as a "Promise-like" for SuperAdminAuditLog.
   * Why is this prefixed with `Prisma__`?
   * Because we want to prevent naming conflicts as mentioned in
   * https://github.com/prisma/prisma-client-js/issues/707
   */
  export interface Prisma__SuperAdminAuditLogClient<T, Null = never, ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise"
    superAdmin<T extends SuperAdminDefaultArgs<ExtArgs> = {}>(args?: Subset<T, SuperAdminDefaultArgs<ExtArgs>>): Prisma__SuperAdminClient<$Result.GetResult<Prisma.$SuperAdminPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>
    company<T extends SuperAdminAuditLog$companyArgs<ExtArgs> = {}>(args?: Subset<T, SuperAdminAuditLog$companyArgs<ExtArgs>>): Prisma__CompanyClient<$Result.GetResult<Prisma.$CompanyPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>
    /**
     * Attaches callbacks for the resolution and/or rejection of the Promise.
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of which ever callback is executed.
     */
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): $Utils.JsPromise<TResult1 | TResult2>
    /**
     * Attaches a callback for only the rejection of the Promise.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A Promise for the completion of the callback.
     */
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): $Utils.JsPromise<T | TResult>
    /**
     * Attaches a callback that is invoked when the Promise is settled (fulfilled or rejected). The
     * resolved value cannot be modified from the callback.
     * @param onfinally The callback to execute when the Promise is settled (fulfilled or rejected).
     * @returns A Promise for the completion of the callback.
     */
    finally(onfinally?: (() => void) | undefined | null): $Utils.JsPromise<T>
  }




  /**
   * Fields of the SuperAdminAuditLog model
   */
  interface SuperAdminAuditLogFieldRefs {
    readonly id: FieldRef<"SuperAdminAuditLog", 'String'>
    readonly superAdminId: FieldRef<"SuperAdminAuditLog", 'String'>
    readonly companyId: FieldRef<"SuperAdminAuditLog", 'String'>
    readonly action: FieldRef<"SuperAdminAuditLog", 'String'>
    readonly metadata: FieldRef<"SuperAdminAuditLog", 'Json'>
    readonly createdAt: FieldRef<"SuperAdminAuditLog", 'DateTime'>
  }
    

  // Custom InputTypes
  /**
   * SuperAdminAuditLog findUnique
   */
  export type SuperAdminAuditLogFindUniqueArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdminAuditLog to fetch.
     */
    where: SuperAdminAuditLogWhereUniqueInput
  }

  /**
   * SuperAdminAuditLog findUniqueOrThrow
   */
  export type SuperAdminAuditLogFindUniqueOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdminAuditLog to fetch.
     */
    where: SuperAdminAuditLogWhereUniqueInput
  }

  /**
   * SuperAdminAuditLog findFirst
   */
  export type SuperAdminAuditLogFindFirstArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdminAuditLog to fetch.
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdminAuditLogs to fetch.
     */
    orderBy?: SuperAdminAuditLogOrderByWithRelationInput | SuperAdminAuditLogOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for SuperAdminAuditLogs.
     */
    cursor?: SuperAdminAuditLogWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdminAuditLogs from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdminAuditLogs.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of SuperAdminAuditLogs.
     */
    distinct?: SuperAdminAuditLogScalarFieldEnum | SuperAdminAuditLogScalarFieldEnum[]
  }

  /**
   * SuperAdminAuditLog findFirstOrThrow
   */
  export type SuperAdminAuditLogFindFirstOrThrowArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdminAuditLog to fetch.
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdminAuditLogs to fetch.
     */
    orderBy?: SuperAdminAuditLogOrderByWithRelationInput | SuperAdminAuditLogOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for searching for SuperAdminAuditLogs.
     */
    cursor?: SuperAdminAuditLogWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdminAuditLogs from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdminAuditLogs.
     */
    skip?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/distinct Distinct Docs}
     * 
     * Filter by unique combinations of SuperAdminAuditLogs.
     */
    distinct?: SuperAdminAuditLogScalarFieldEnum | SuperAdminAuditLogScalarFieldEnum[]
  }

  /**
   * SuperAdminAuditLog findMany
   */
  export type SuperAdminAuditLogFindManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * Filter, which SuperAdminAuditLogs to fetch.
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/sorting Sorting Docs}
     * 
     * Determine the order of SuperAdminAuditLogs to fetch.
     */
    orderBy?: SuperAdminAuditLogOrderByWithRelationInput | SuperAdminAuditLogOrderByWithRelationInput[]
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination#cursor-based-pagination Cursor Docs}
     * 
     * Sets the position for listing SuperAdminAuditLogs.
     */
    cursor?: SuperAdminAuditLogWhereUniqueInput
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Take `±n` SuperAdminAuditLogs from the position of the cursor.
     */
    take?: number
    /**
     * {@link https://www.prisma.io/docs/concepts/components/prisma-client/pagination Pagination Docs}
     * 
     * Skip the first `n` SuperAdminAuditLogs.
     */
    skip?: number
    distinct?: SuperAdminAuditLogScalarFieldEnum | SuperAdminAuditLogScalarFieldEnum[]
  }

  /**
   * SuperAdminAuditLog create
   */
  export type SuperAdminAuditLogCreateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * The data needed to create a SuperAdminAuditLog.
     */
    data: XOR<SuperAdminAuditLogCreateInput, SuperAdminAuditLogUncheckedCreateInput>
  }

  /**
   * SuperAdminAuditLog createMany
   */
  export type SuperAdminAuditLogCreateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to create many SuperAdminAuditLogs.
     */
    data: SuperAdminAuditLogCreateManyInput | SuperAdminAuditLogCreateManyInput[]
    skipDuplicates?: boolean
  }

  /**
   * SuperAdminAuditLog createManyAndReturn
   */
  export type SuperAdminAuditLogCreateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelectCreateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * The data used to create many SuperAdminAuditLogs.
     */
    data: SuperAdminAuditLogCreateManyInput | SuperAdminAuditLogCreateManyInput[]
    skipDuplicates?: boolean
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogIncludeCreateManyAndReturn<ExtArgs> | null
  }

  /**
   * SuperAdminAuditLog update
   */
  export type SuperAdminAuditLogUpdateArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * The data needed to update a SuperAdminAuditLog.
     */
    data: XOR<SuperAdminAuditLogUpdateInput, SuperAdminAuditLogUncheckedUpdateInput>
    /**
     * Choose, which SuperAdminAuditLog to update.
     */
    where: SuperAdminAuditLogWhereUniqueInput
  }

  /**
   * SuperAdminAuditLog updateMany
   */
  export type SuperAdminAuditLogUpdateManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * The data used to update SuperAdminAuditLogs.
     */
    data: XOR<SuperAdminAuditLogUpdateManyMutationInput, SuperAdminAuditLogUncheckedUpdateManyInput>
    /**
     * Filter which SuperAdminAuditLogs to update
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * Limit how many SuperAdminAuditLogs to update.
     */
    limit?: number
  }

  /**
   * SuperAdminAuditLog updateManyAndReturn
   */
  export type SuperAdminAuditLogUpdateManyAndReturnArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelectUpdateManyAndReturn<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * The data used to update SuperAdminAuditLogs.
     */
    data: XOR<SuperAdminAuditLogUpdateManyMutationInput, SuperAdminAuditLogUncheckedUpdateManyInput>
    /**
     * Filter which SuperAdminAuditLogs to update
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * Limit how many SuperAdminAuditLogs to update.
     */
    limit?: number
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogIncludeUpdateManyAndReturn<ExtArgs> | null
  }

  /**
   * SuperAdminAuditLog upsert
   */
  export type SuperAdminAuditLogUpsertArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * The filter to search for the SuperAdminAuditLog to update in case it exists.
     */
    where: SuperAdminAuditLogWhereUniqueInput
    /**
     * In case the SuperAdminAuditLog found by the `where` argument doesn't exist, create a new SuperAdminAuditLog with this data.
     */
    create: XOR<SuperAdminAuditLogCreateInput, SuperAdminAuditLogUncheckedCreateInput>
    /**
     * In case the SuperAdminAuditLog was found with the provided `where` argument, update it with this data.
     */
    update: XOR<SuperAdminAuditLogUpdateInput, SuperAdminAuditLogUncheckedUpdateInput>
  }

  /**
   * SuperAdminAuditLog delete
   */
  export type SuperAdminAuditLogDeleteArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
    /**
     * Filter which SuperAdminAuditLog to delete.
     */
    where: SuperAdminAuditLogWhereUniqueInput
  }

  /**
   * SuperAdminAuditLog deleteMany
   */
  export type SuperAdminAuditLogDeleteManyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Filter which SuperAdminAuditLogs to delete
     */
    where?: SuperAdminAuditLogWhereInput
    /**
     * Limit how many SuperAdminAuditLogs to delete.
     */
    limit?: number
  }

  /**
   * SuperAdminAuditLog.company
   */
  export type SuperAdminAuditLog$companyArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the Company
     */
    select?: CompanySelect<ExtArgs> | null
    /**
     * Omit specific fields from the Company
     */
    omit?: CompanyOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: CompanyInclude<ExtArgs> | null
    where?: CompanyWhereInput
  }

  /**
   * SuperAdminAuditLog without action
   */
  export type SuperAdminAuditLogDefaultArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = {
    /**
     * Select specific fields to fetch from the SuperAdminAuditLog
     */
    select?: SuperAdminAuditLogSelect<ExtArgs> | null
    /**
     * Omit specific fields from the SuperAdminAuditLog
     */
    omit?: SuperAdminAuditLogOmit<ExtArgs> | null
    /**
     * Choose, which related nodes to fetch as well
     */
    include?: SuperAdminAuditLogInclude<ExtArgs> | null
  }


  /**
   * Enums
   */

  export const TransactionIsolationLevel: {
    ReadUncommitted: 'ReadUncommitted',
    ReadCommitted: 'ReadCommitted',
    RepeatableRead: 'RepeatableRead',
    Serializable: 'Serializable'
  };

  export type TransactionIsolationLevel = (typeof TransactionIsolationLevel)[keyof typeof TransactionIsolationLevel]


  export const SuperAdminScalarFieldEnum: {
    id: 'id',
    email: 'email',
    passwordHash: 'passwordHash',
    name: 'name',
    isActive: 'isActive',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
  };

  export type SuperAdminScalarFieldEnum = (typeof SuperAdminScalarFieldEnum)[keyof typeof SuperAdminScalarFieldEnum]


  export const CompanyScalarFieldEnum: {
    id: 'id',
    name: 'name',
    slug: 'slug',
    logoUrl: 'logoUrl',
    status: 'status',
    dbName: 'dbName',
    databaseUrl: 'databaseUrl',
    primaryAdminEmail: 'primaryAdminEmail',
    plan: 'plan',
    maxAdmins: 'maxAdmins',
    maxJobs: 'maxJobs',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
  };

  export type CompanyScalarFieldEnum = (typeof CompanyScalarFieldEnum)[keyof typeof CompanyScalarFieldEnum]


  export const CompanyAdminIdentityScalarFieldEnum: {
    id: 'id',
    companyId: 'companyId',
    email: 'email',
    createdAt: 'createdAt'
  };

  export type CompanyAdminIdentityScalarFieldEnum = (typeof CompanyAdminIdentityScalarFieldEnum)[keyof typeof CompanyAdminIdentityScalarFieldEnum]


  export const SuperAdminAuditLogScalarFieldEnum: {
    id: 'id',
    superAdminId: 'superAdminId',
    companyId: 'companyId',
    action: 'action',
    metadata: 'metadata',
    createdAt: 'createdAt'
  };

  export type SuperAdminAuditLogScalarFieldEnum = (typeof SuperAdminAuditLogScalarFieldEnum)[keyof typeof SuperAdminAuditLogScalarFieldEnum]


  export const SortOrder: {
    asc: 'asc',
    desc: 'desc'
  };

  export type SortOrder = (typeof SortOrder)[keyof typeof SortOrder]


  export const NullableJsonNullValueInput: {
    DbNull: typeof DbNull,
    JsonNull: typeof JsonNull
  };

  export type NullableJsonNullValueInput = (typeof NullableJsonNullValueInput)[keyof typeof NullableJsonNullValueInput]


  export const QueryMode: {
    default: 'default',
    insensitive: 'insensitive'
  };

  export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode]


  export const NullsOrder: {
    first: 'first',
    last: 'last'
  };

  export type NullsOrder = (typeof NullsOrder)[keyof typeof NullsOrder]


  export const JsonNullValueFilter: {
    DbNull: typeof DbNull,
    JsonNull: typeof JsonNull,
    AnyNull: typeof AnyNull
  };

  export type JsonNullValueFilter = (typeof JsonNullValueFilter)[keyof typeof JsonNullValueFilter]


  /**
   * Field references
   */


  /**
   * Reference to a field of type 'String'
   */
  export type StringFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'String'>
    


  /**
   * Reference to a field of type 'String[]'
   */
  export type ListStringFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'String[]'>
    


  /**
   * Reference to a field of type 'Boolean'
   */
  export type BooleanFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Boolean'>
    


  /**
   * Reference to a field of type 'DateTime'
   */
  export type DateTimeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'DateTime'>
    


  /**
   * Reference to a field of type 'DateTime[]'
   */
  export type ListDateTimeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'DateTime[]'>
    


  /**
   * Reference to a field of type 'CompanyStatus'
   */
  export type EnumCompanyStatusFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'CompanyStatus'>
    


  /**
   * Reference to a field of type 'CompanyStatus[]'
   */
  export type ListEnumCompanyStatusFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'CompanyStatus[]'>
    


  /**
   * Reference to a field of type 'Int'
   */
  export type IntFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Int'>
    


  /**
   * Reference to a field of type 'Int[]'
   */
  export type ListIntFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Int[]'>
    


  /**
   * Reference to a field of type 'Json'
   */
  export type JsonFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Json'>
    


  /**
   * Reference to a field of type 'QueryMode'
   */
  export type EnumQueryModeFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'QueryMode'>
    


  /**
   * Reference to a field of type 'Float'
   */
  export type FloatFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Float'>
    


  /**
   * Reference to a field of type 'Float[]'
   */
  export type ListFloatFieldRefInput<$PrismaModel> = FieldRefInputType<$PrismaModel, 'Float[]'>
    
  /**
   * Deep Input Types
   */


  export type SuperAdminWhereInput = {
    AND?: SuperAdminWhereInput | SuperAdminWhereInput[]
    OR?: SuperAdminWhereInput[]
    NOT?: SuperAdminWhereInput | SuperAdminWhereInput[]
    id?: StringFilter<"SuperAdmin"> | string
    email?: StringFilter<"SuperAdmin"> | string
    passwordHash?: StringFilter<"SuperAdmin"> | string
    name?: StringFilter<"SuperAdmin"> | string
    isActive?: BoolFilter<"SuperAdmin"> | boolean
    createdAt?: DateTimeFilter<"SuperAdmin"> | Date | string
    updatedAt?: DateTimeFilter<"SuperAdmin"> | Date | string
    auditLogs?: SuperAdminAuditLogListRelationFilter
  }

  export type SuperAdminOrderByWithRelationInput = {
    id?: SortOrder
    email?: SortOrder
    passwordHash?: SortOrder
    name?: SortOrder
    isActive?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
    auditLogs?: SuperAdminAuditLogOrderByRelationAggregateInput
  }

  export type SuperAdminWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    email?: string
    AND?: SuperAdminWhereInput | SuperAdminWhereInput[]
    OR?: SuperAdminWhereInput[]
    NOT?: SuperAdminWhereInput | SuperAdminWhereInput[]
    passwordHash?: StringFilter<"SuperAdmin"> | string
    name?: StringFilter<"SuperAdmin"> | string
    isActive?: BoolFilter<"SuperAdmin"> | boolean
    createdAt?: DateTimeFilter<"SuperAdmin"> | Date | string
    updatedAt?: DateTimeFilter<"SuperAdmin"> | Date | string
    auditLogs?: SuperAdminAuditLogListRelationFilter
  }, "id" | "email">

  export type SuperAdminOrderByWithAggregationInput = {
    id?: SortOrder
    email?: SortOrder
    passwordHash?: SortOrder
    name?: SortOrder
    isActive?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
    _count?: SuperAdminCountOrderByAggregateInput
    _max?: SuperAdminMaxOrderByAggregateInput
    _min?: SuperAdminMinOrderByAggregateInput
  }

  export type SuperAdminScalarWhereWithAggregatesInput = {
    AND?: SuperAdminScalarWhereWithAggregatesInput | SuperAdminScalarWhereWithAggregatesInput[]
    OR?: SuperAdminScalarWhereWithAggregatesInput[]
    NOT?: SuperAdminScalarWhereWithAggregatesInput | SuperAdminScalarWhereWithAggregatesInput[]
    id?: StringWithAggregatesFilter<"SuperAdmin"> | string
    email?: StringWithAggregatesFilter<"SuperAdmin"> | string
    passwordHash?: StringWithAggregatesFilter<"SuperAdmin"> | string
    name?: StringWithAggregatesFilter<"SuperAdmin"> | string
    isActive?: BoolWithAggregatesFilter<"SuperAdmin"> | boolean
    createdAt?: DateTimeWithAggregatesFilter<"SuperAdmin"> | Date | string
    updatedAt?: DateTimeWithAggregatesFilter<"SuperAdmin"> | Date | string
  }

  export type CompanyWhereInput = {
    AND?: CompanyWhereInput | CompanyWhereInput[]
    OR?: CompanyWhereInput[]
    NOT?: CompanyWhereInput | CompanyWhereInput[]
    id?: StringFilter<"Company"> | string
    name?: StringFilter<"Company"> | string
    slug?: StringFilter<"Company"> | string
    logoUrl?: StringNullableFilter<"Company"> | string | null
    status?: EnumCompanyStatusFilter<"Company"> | $Enums.CompanyStatus
    dbName?: StringFilter<"Company"> | string
    databaseUrl?: StringFilter<"Company"> | string
    primaryAdminEmail?: StringFilter<"Company"> | string
    plan?: StringFilter<"Company"> | string
    maxAdmins?: IntFilter<"Company"> | number
    maxJobs?: IntFilter<"Company"> | number
    createdAt?: DateTimeFilter<"Company"> | Date | string
    updatedAt?: DateTimeFilter<"Company"> | Date | string
    auditLogs?: SuperAdminAuditLogListRelationFilter
    adminAccounts?: CompanyAdminIdentityListRelationFilter
  }

  export type CompanyOrderByWithRelationInput = {
    id?: SortOrder
    name?: SortOrder
    slug?: SortOrder
    logoUrl?: SortOrderInput | SortOrder
    status?: SortOrder
    dbName?: SortOrder
    databaseUrl?: SortOrder
    primaryAdminEmail?: SortOrder
    plan?: SortOrder
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
    auditLogs?: SuperAdminAuditLogOrderByRelationAggregateInput
    adminAccounts?: CompanyAdminIdentityOrderByRelationAggregateInput
  }

  export type CompanyWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    slug?: string
    dbName?: string
    AND?: CompanyWhereInput | CompanyWhereInput[]
    OR?: CompanyWhereInput[]
    NOT?: CompanyWhereInput | CompanyWhereInput[]
    name?: StringFilter<"Company"> | string
    logoUrl?: StringNullableFilter<"Company"> | string | null
    status?: EnumCompanyStatusFilter<"Company"> | $Enums.CompanyStatus
    databaseUrl?: StringFilter<"Company"> | string
    primaryAdminEmail?: StringFilter<"Company"> | string
    plan?: StringFilter<"Company"> | string
    maxAdmins?: IntFilter<"Company"> | number
    maxJobs?: IntFilter<"Company"> | number
    createdAt?: DateTimeFilter<"Company"> | Date | string
    updatedAt?: DateTimeFilter<"Company"> | Date | string
    auditLogs?: SuperAdminAuditLogListRelationFilter
    adminAccounts?: CompanyAdminIdentityListRelationFilter
  }, "id" | "slug" | "dbName">

  export type CompanyOrderByWithAggregationInput = {
    id?: SortOrder
    name?: SortOrder
    slug?: SortOrder
    logoUrl?: SortOrderInput | SortOrder
    status?: SortOrder
    dbName?: SortOrder
    databaseUrl?: SortOrder
    primaryAdminEmail?: SortOrder
    plan?: SortOrder
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
    _count?: CompanyCountOrderByAggregateInput
    _avg?: CompanyAvgOrderByAggregateInput
    _max?: CompanyMaxOrderByAggregateInput
    _min?: CompanyMinOrderByAggregateInput
    _sum?: CompanySumOrderByAggregateInput
  }

  export type CompanyScalarWhereWithAggregatesInput = {
    AND?: CompanyScalarWhereWithAggregatesInput | CompanyScalarWhereWithAggregatesInput[]
    OR?: CompanyScalarWhereWithAggregatesInput[]
    NOT?: CompanyScalarWhereWithAggregatesInput | CompanyScalarWhereWithAggregatesInput[]
    id?: StringWithAggregatesFilter<"Company"> | string
    name?: StringWithAggregatesFilter<"Company"> | string
    slug?: StringWithAggregatesFilter<"Company"> | string
    logoUrl?: StringNullableWithAggregatesFilter<"Company"> | string | null
    status?: EnumCompanyStatusWithAggregatesFilter<"Company"> | $Enums.CompanyStatus
    dbName?: StringWithAggregatesFilter<"Company"> | string
    databaseUrl?: StringWithAggregatesFilter<"Company"> | string
    primaryAdminEmail?: StringWithAggregatesFilter<"Company"> | string
    plan?: StringWithAggregatesFilter<"Company"> | string
    maxAdmins?: IntWithAggregatesFilter<"Company"> | number
    maxJobs?: IntWithAggregatesFilter<"Company"> | number
    createdAt?: DateTimeWithAggregatesFilter<"Company"> | Date | string
    updatedAt?: DateTimeWithAggregatesFilter<"Company"> | Date | string
  }

  export type CompanyAdminIdentityWhereInput = {
    AND?: CompanyAdminIdentityWhereInput | CompanyAdminIdentityWhereInput[]
    OR?: CompanyAdminIdentityWhereInput[]
    NOT?: CompanyAdminIdentityWhereInput | CompanyAdminIdentityWhereInput[]
    id?: StringFilter<"CompanyAdminIdentity"> | string
    companyId?: StringFilter<"CompanyAdminIdentity"> | string
    email?: StringFilter<"CompanyAdminIdentity"> | string
    createdAt?: DateTimeFilter<"CompanyAdminIdentity"> | Date | string
    company?: XOR<CompanyScalarRelationFilter, CompanyWhereInput>
  }

  export type CompanyAdminIdentityOrderByWithRelationInput = {
    id?: SortOrder
    companyId?: SortOrder
    email?: SortOrder
    createdAt?: SortOrder
    company?: CompanyOrderByWithRelationInput
  }

  export type CompanyAdminIdentityWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    companyId_email?: CompanyAdminIdentityCompanyIdEmailCompoundUniqueInput
    AND?: CompanyAdminIdentityWhereInput | CompanyAdminIdentityWhereInput[]
    OR?: CompanyAdminIdentityWhereInput[]
    NOT?: CompanyAdminIdentityWhereInput | CompanyAdminIdentityWhereInput[]
    companyId?: StringFilter<"CompanyAdminIdentity"> | string
    email?: StringFilter<"CompanyAdminIdentity"> | string
    createdAt?: DateTimeFilter<"CompanyAdminIdentity"> | Date | string
    company?: XOR<CompanyScalarRelationFilter, CompanyWhereInput>
  }, "id" | "companyId_email">

  export type CompanyAdminIdentityOrderByWithAggregationInput = {
    id?: SortOrder
    companyId?: SortOrder
    email?: SortOrder
    createdAt?: SortOrder
    _count?: CompanyAdminIdentityCountOrderByAggregateInput
    _max?: CompanyAdminIdentityMaxOrderByAggregateInput
    _min?: CompanyAdminIdentityMinOrderByAggregateInput
  }

  export type CompanyAdminIdentityScalarWhereWithAggregatesInput = {
    AND?: CompanyAdminIdentityScalarWhereWithAggregatesInput | CompanyAdminIdentityScalarWhereWithAggregatesInput[]
    OR?: CompanyAdminIdentityScalarWhereWithAggregatesInput[]
    NOT?: CompanyAdminIdentityScalarWhereWithAggregatesInput | CompanyAdminIdentityScalarWhereWithAggregatesInput[]
    id?: StringWithAggregatesFilter<"CompanyAdminIdentity"> | string
    companyId?: StringWithAggregatesFilter<"CompanyAdminIdentity"> | string
    email?: StringWithAggregatesFilter<"CompanyAdminIdentity"> | string
    createdAt?: DateTimeWithAggregatesFilter<"CompanyAdminIdentity"> | Date | string
  }

  export type SuperAdminAuditLogWhereInput = {
    AND?: SuperAdminAuditLogWhereInput | SuperAdminAuditLogWhereInput[]
    OR?: SuperAdminAuditLogWhereInput[]
    NOT?: SuperAdminAuditLogWhereInput | SuperAdminAuditLogWhereInput[]
    id?: StringFilter<"SuperAdminAuditLog"> | string
    superAdminId?: StringFilter<"SuperAdminAuditLog"> | string
    companyId?: StringNullableFilter<"SuperAdminAuditLog"> | string | null
    action?: StringFilter<"SuperAdminAuditLog"> | string
    metadata?: JsonNullableFilter<"SuperAdminAuditLog">
    createdAt?: DateTimeFilter<"SuperAdminAuditLog"> | Date | string
    superAdmin?: XOR<SuperAdminScalarRelationFilter, SuperAdminWhereInput>
    company?: XOR<CompanyNullableScalarRelationFilter, CompanyWhereInput> | null
  }

  export type SuperAdminAuditLogOrderByWithRelationInput = {
    id?: SortOrder
    superAdminId?: SortOrder
    companyId?: SortOrderInput | SortOrder
    action?: SortOrder
    metadata?: SortOrderInput | SortOrder
    createdAt?: SortOrder
    superAdmin?: SuperAdminOrderByWithRelationInput
    company?: CompanyOrderByWithRelationInput
  }

  export type SuperAdminAuditLogWhereUniqueInput = Prisma.AtLeast<{
    id?: string
    AND?: SuperAdminAuditLogWhereInput | SuperAdminAuditLogWhereInput[]
    OR?: SuperAdminAuditLogWhereInput[]
    NOT?: SuperAdminAuditLogWhereInput | SuperAdminAuditLogWhereInput[]
    superAdminId?: StringFilter<"SuperAdminAuditLog"> | string
    companyId?: StringNullableFilter<"SuperAdminAuditLog"> | string | null
    action?: StringFilter<"SuperAdminAuditLog"> | string
    metadata?: JsonNullableFilter<"SuperAdminAuditLog">
    createdAt?: DateTimeFilter<"SuperAdminAuditLog"> | Date | string
    superAdmin?: XOR<SuperAdminScalarRelationFilter, SuperAdminWhereInput>
    company?: XOR<CompanyNullableScalarRelationFilter, CompanyWhereInput> | null
  }, "id">

  export type SuperAdminAuditLogOrderByWithAggregationInput = {
    id?: SortOrder
    superAdminId?: SortOrder
    companyId?: SortOrderInput | SortOrder
    action?: SortOrder
    metadata?: SortOrderInput | SortOrder
    createdAt?: SortOrder
    _count?: SuperAdminAuditLogCountOrderByAggregateInput
    _max?: SuperAdminAuditLogMaxOrderByAggregateInput
    _min?: SuperAdminAuditLogMinOrderByAggregateInput
  }

  export type SuperAdminAuditLogScalarWhereWithAggregatesInput = {
    AND?: SuperAdminAuditLogScalarWhereWithAggregatesInput | SuperAdminAuditLogScalarWhereWithAggregatesInput[]
    OR?: SuperAdminAuditLogScalarWhereWithAggregatesInput[]
    NOT?: SuperAdminAuditLogScalarWhereWithAggregatesInput | SuperAdminAuditLogScalarWhereWithAggregatesInput[]
    id?: StringWithAggregatesFilter<"SuperAdminAuditLog"> | string
    superAdminId?: StringWithAggregatesFilter<"SuperAdminAuditLog"> | string
    companyId?: StringNullableWithAggregatesFilter<"SuperAdminAuditLog"> | string | null
    action?: StringWithAggregatesFilter<"SuperAdminAuditLog"> | string
    metadata?: JsonNullableWithAggregatesFilter<"SuperAdminAuditLog">
    createdAt?: DateTimeWithAggregatesFilter<"SuperAdminAuditLog"> | Date | string
  }

  export type SuperAdminCreateInput = {
    id?: string
    email: string
    passwordHash: string
    name: string
    isActive?: boolean
    createdAt?: Date | string
    updatedAt?: Date | string
    auditLogs?: SuperAdminAuditLogCreateNestedManyWithoutSuperAdminInput
  }

  export type SuperAdminUncheckedCreateInput = {
    id?: string
    email: string
    passwordHash: string
    name: string
    isActive?: boolean
    createdAt?: Date | string
    updatedAt?: Date | string
    auditLogs?: SuperAdminAuditLogUncheckedCreateNestedManyWithoutSuperAdminInput
  }

  export type SuperAdminUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    passwordHash?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    isActive?: BoolFieldUpdateOperationsInput | boolean
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    auditLogs?: SuperAdminAuditLogUpdateManyWithoutSuperAdminNestedInput
  }

  export type SuperAdminUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    passwordHash?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    isActive?: BoolFieldUpdateOperationsInput | boolean
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    auditLogs?: SuperAdminAuditLogUncheckedUpdateManyWithoutSuperAdminNestedInput
  }

  export type SuperAdminCreateManyInput = {
    id?: string
    email: string
    passwordHash: string
    name: string
    isActive?: boolean
    createdAt?: Date | string
    updatedAt?: Date | string
  }

  export type SuperAdminUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    passwordHash?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    isActive?: BoolFieldUpdateOperationsInput | boolean
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    passwordHash?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    isActive?: BoolFieldUpdateOperationsInput | boolean
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyCreateInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
    auditLogs?: SuperAdminAuditLogCreateNestedManyWithoutCompanyInput
    adminAccounts?: CompanyAdminIdentityCreateNestedManyWithoutCompanyInput
  }

  export type CompanyUncheckedCreateInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
    auditLogs?: SuperAdminAuditLogUncheckedCreateNestedManyWithoutCompanyInput
    adminAccounts?: CompanyAdminIdentityUncheckedCreateNestedManyWithoutCompanyInput
  }

  export type CompanyUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    auditLogs?: SuperAdminAuditLogUpdateManyWithoutCompanyNestedInput
    adminAccounts?: CompanyAdminIdentityUpdateManyWithoutCompanyNestedInput
  }

  export type CompanyUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    auditLogs?: SuperAdminAuditLogUncheckedUpdateManyWithoutCompanyNestedInput
    adminAccounts?: CompanyAdminIdentityUncheckedUpdateManyWithoutCompanyNestedInput
  }

  export type CompanyCreateManyInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
  }

  export type CompanyUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyAdminIdentityCreateInput = {
    id?: string
    email: string
    createdAt?: Date | string
    company: CompanyCreateNestedOneWithoutAdminAccountsInput
  }

  export type CompanyAdminIdentityUncheckedCreateInput = {
    id?: string
    companyId: string
    email: string
    createdAt?: Date | string
  }

  export type CompanyAdminIdentityUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    company?: CompanyUpdateOneRequiredWithoutAdminAccountsNestedInput
  }

  export type CompanyAdminIdentityUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    companyId?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyAdminIdentityCreateManyInput = {
    id?: string
    companyId: string
    email: string
    createdAt?: Date | string
  }

  export type CompanyAdminIdentityUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyAdminIdentityUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    companyId?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminAuditLogCreateInput = {
    id?: string
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
    superAdmin: SuperAdminCreateNestedOneWithoutAuditLogsInput
    company?: CompanyCreateNestedOneWithoutAuditLogsInput
  }

  export type SuperAdminAuditLogUncheckedCreateInput = {
    id?: string
    superAdminId: string
    companyId?: string | null
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
  }

  export type SuperAdminAuditLogUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    superAdmin?: SuperAdminUpdateOneRequiredWithoutAuditLogsNestedInput
    company?: CompanyUpdateOneWithoutAuditLogsNestedInput
  }

  export type SuperAdminAuditLogUncheckedUpdateInput = {
    id?: StringFieldUpdateOperationsInput | string
    superAdminId?: StringFieldUpdateOperationsInput | string
    companyId?: NullableStringFieldUpdateOperationsInput | string | null
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminAuditLogCreateManyInput = {
    id?: string
    superAdminId: string
    companyId?: string | null
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
  }

  export type SuperAdminAuditLogUpdateManyMutationInput = {
    id?: StringFieldUpdateOperationsInput | string
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminAuditLogUncheckedUpdateManyInput = {
    id?: StringFieldUpdateOperationsInput | string
    superAdminId?: StringFieldUpdateOperationsInput | string
    companyId?: NullableStringFieldUpdateOperationsInput | string | null
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type StringFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringFilter<$PrismaModel> | string
  }

  export type BoolFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolFilter<$PrismaModel> | boolean
  }

  export type DateTimeFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeFilter<$PrismaModel> | Date | string
  }

  export type SuperAdminAuditLogListRelationFilter = {
    every?: SuperAdminAuditLogWhereInput
    some?: SuperAdminAuditLogWhereInput
    none?: SuperAdminAuditLogWhereInput
  }

  export type SuperAdminAuditLogOrderByRelationAggregateInput = {
    _count?: SortOrder
  }

  export type SuperAdminCountOrderByAggregateInput = {
    id?: SortOrder
    email?: SortOrder
    passwordHash?: SortOrder
    name?: SortOrder
    isActive?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
  }

  export type SuperAdminMaxOrderByAggregateInput = {
    id?: SortOrder
    email?: SortOrder
    passwordHash?: SortOrder
    name?: SortOrder
    isActive?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
  }

  export type SuperAdminMinOrderByAggregateInput = {
    id?: SortOrder
    email?: SortOrder
    passwordHash?: SortOrder
    name?: SortOrder
    isActive?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
  }

  export type StringWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringWithAggregatesFilter<$PrismaModel> | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedStringFilter<$PrismaModel>
    _max?: NestedStringFilter<$PrismaModel>
  }

  export type BoolWithAggregatesFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolWithAggregatesFilter<$PrismaModel> | boolean
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedBoolFilter<$PrismaModel>
    _max?: NestedBoolFilter<$PrismaModel>
  }

  export type DateTimeWithAggregatesFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeWithAggregatesFilter<$PrismaModel> | Date | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedDateTimeFilter<$PrismaModel>
    _max?: NestedDateTimeFilter<$PrismaModel>
  }

  export type StringNullableFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringNullableFilter<$PrismaModel> | string | null
  }

  export type EnumCompanyStatusFilter<$PrismaModel = never> = {
    equals?: $Enums.CompanyStatus | EnumCompanyStatusFieldRefInput<$PrismaModel>
    in?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumCompanyStatusFilter<$PrismaModel> | $Enums.CompanyStatus
  }

  export type IntFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntFilter<$PrismaModel> | number
  }

  export type CompanyAdminIdentityListRelationFilter = {
    every?: CompanyAdminIdentityWhereInput
    some?: CompanyAdminIdentityWhereInput
    none?: CompanyAdminIdentityWhereInput
  }

  export type SortOrderInput = {
    sort: SortOrder
    nulls?: NullsOrder
  }

  export type CompanyAdminIdentityOrderByRelationAggregateInput = {
    _count?: SortOrder
  }

  export type CompanyCountOrderByAggregateInput = {
    id?: SortOrder
    name?: SortOrder
    slug?: SortOrder
    logoUrl?: SortOrder
    status?: SortOrder
    dbName?: SortOrder
    databaseUrl?: SortOrder
    primaryAdminEmail?: SortOrder
    plan?: SortOrder
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
  }

  export type CompanyAvgOrderByAggregateInput = {
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
  }

  export type CompanyMaxOrderByAggregateInput = {
    id?: SortOrder
    name?: SortOrder
    slug?: SortOrder
    logoUrl?: SortOrder
    status?: SortOrder
    dbName?: SortOrder
    databaseUrl?: SortOrder
    primaryAdminEmail?: SortOrder
    plan?: SortOrder
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
  }

  export type CompanyMinOrderByAggregateInput = {
    id?: SortOrder
    name?: SortOrder
    slug?: SortOrder
    logoUrl?: SortOrder
    status?: SortOrder
    dbName?: SortOrder
    databaseUrl?: SortOrder
    primaryAdminEmail?: SortOrder
    plan?: SortOrder
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
    createdAt?: SortOrder
    updatedAt?: SortOrder
  }

  export type CompanySumOrderByAggregateInput = {
    maxAdmins?: SortOrder
    maxJobs?: SortOrder
  }

  export type StringNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    mode?: QueryMode
    not?: NestedStringNullableWithAggregatesFilter<$PrismaModel> | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedStringNullableFilter<$PrismaModel>
    _max?: NestedStringNullableFilter<$PrismaModel>
  }

  export type EnumCompanyStatusWithAggregatesFilter<$PrismaModel = never> = {
    equals?: $Enums.CompanyStatus | EnumCompanyStatusFieldRefInput<$PrismaModel>
    in?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumCompanyStatusWithAggregatesFilter<$PrismaModel> | $Enums.CompanyStatus
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedEnumCompanyStatusFilter<$PrismaModel>
    _max?: NestedEnumCompanyStatusFilter<$PrismaModel>
  }

  export type IntWithAggregatesFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntWithAggregatesFilter<$PrismaModel> | number
    _count?: NestedIntFilter<$PrismaModel>
    _avg?: NestedFloatFilter<$PrismaModel>
    _sum?: NestedIntFilter<$PrismaModel>
    _min?: NestedIntFilter<$PrismaModel>
    _max?: NestedIntFilter<$PrismaModel>
  }

  export type CompanyScalarRelationFilter = {
    is?: CompanyWhereInput
    isNot?: CompanyWhereInput
  }

  export type CompanyAdminIdentityCompanyIdEmailCompoundUniqueInput = {
    companyId: string
    email: string
  }

  export type CompanyAdminIdentityCountOrderByAggregateInput = {
    id?: SortOrder
    companyId?: SortOrder
    email?: SortOrder
    createdAt?: SortOrder
  }

  export type CompanyAdminIdentityMaxOrderByAggregateInput = {
    id?: SortOrder
    companyId?: SortOrder
    email?: SortOrder
    createdAt?: SortOrder
  }

  export type CompanyAdminIdentityMinOrderByAggregateInput = {
    id?: SortOrder
    companyId?: SortOrder
    email?: SortOrder
    createdAt?: SortOrder
  }
  export type JsonNullableFilter<$PrismaModel = never> =
    | PatchUndefined<
        Either<Required<JsonNullableFilterBase<$PrismaModel>>, Exclude<keyof Required<JsonNullableFilterBase<$PrismaModel>>, 'path'>>,
        Required<JsonNullableFilterBase<$PrismaModel>>
      >
    | OptionalFlat<Omit<Required<JsonNullableFilterBase<$PrismaModel>>, 'path'>>

  export type JsonNullableFilterBase<$PrismaModel = never> = {
    equals?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | JsonNullValueFilter
    path?: string[]
    mode?: QueryMode | EnumQueryModeFieldRefInput<$PrismaModel>
    string_contains?: string | StringFieldRefInput<$PrismaModel>
    string_starts_with?: string | StringFieldRefInput<$PrismaModel>
    string_ends_with?: string | StringFieldRefInput<$PrismaModel>
    array_starts_with?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    array_ends_with?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    array_contains?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    lt?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    lte?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    gt?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    gte?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    not?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | JsonNullValueFilter
  }

  export type SuperAdminScalarRelationFilter = {
    is?: SuperAdminWhereInput
    isNot?: SuperAdminWhereInput
  }

  export type CompanyNullableScalarRelationFilter = {
    is?: CompanyWhereInput | null
    isNot?: CompanyWhereInput | null
  }

  export type SuperAdminAuditLogCountOrderByAggregateInput = {
    id?: SortOrder
    superAdminId?: SortOrder
    companyId?: SortOrder
    action?: SortOrder
    metadata?: SortOrder
    createdAt?: SortOrder
  }

  export type SuperAdminAuditLogMaxOrderByAggregateInput = {
    id?: SortOrder
    superAdminId?: SortOrder
    companyId?: SortOrder
    action?: SortOrder
    createdAt?: SortOrder
  }

  export type SuperAdminAuditLogMinOrderByAggregateInput = {
    id?: SortOrder
    superAdminId?: SortOrder
    companyId?: SortOrder
    action?: SortOrder
    createdAt?: SortOrder
  }
  export type JsonNullableWithAggregatesFilter<$PrismaModel = never> =
    | PatchUndefined<
        Either<Required<JsonNullableWithAggregatesFilterBase<$PrismaModel>>, Exclude<keyof Required<JsonNullableWithAggregatesFilterBase<$PrismaModel>>, 'path'>>,
        Required<JsonNullableWithAggregatesFilterBase<$PrismaModel>>
      >
    | OptionalFlat<Omit<Required<JsonNullableWithAggregatesFilterBase<$PrismaModel>>, 'path'>>

  export type JsonNullableWithAggregatesFilterBase<$PrismaModel = never> = {
    equals?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | JsonNullValueFilter
    path?: string[]
    mode?: QueryMode | EnumQueryModeFieldRefInput<$PrismaModel>
    string_contains?: string | StringFieldRefInput<$PrismaModel>
    string_starts_with?: string | StringFieldRefInput<$PrismaModel>
    string_ends_with?: string | StringFieldRefInput<$PrismaModel>
    array_starts_with?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    array_ends_with?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    array_contains?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    lt?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    lte?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    gt?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    gte?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    not?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | JsonNullValueFilter
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedJsonNullableFilter<$PrismaModel>
    _max?: NestedJsonNullableFilter<$PrismaModel>
  }

  export type SuperAdminAuditLogCreateNestedManyWithoutSuperAdminInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput> | SuperAdminAuditLogCreateWithoutSuperAdminInput[] | SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput | SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput[]
    createMany?: SuperAdminAuditLogCreateManySuperAdminInputEnvelope
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
  }

  export type SuperAdminAuditLogUncheckedCreateNestedManyWithoutSuperAdminInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput> | SuperAdminAuditLogCreateWithoutSuperAdminInput[] | SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput | SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput[]
    createMany?: SuperAdminAuditLogCreateManySuperAdminInputEnvelope
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
  }

  export type StringFieldUpdateOperationsInput = {
    set?: string
  }

  export type BoolFieldUpdateOperationsInput = {
    set?: boolean
  }

  export type DateTimeFieldUpdateOperationsInput = {
    set?: Date | string
  }

  export type SuperAdminAuditLogUpdateManyWithoutSuperAdminNestedInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput> | SuperAdminAuditLogCreateWithoutSuperAdminInput[] | SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput | SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput[]
    upsert?: SuperAdminAuditLogUpsertWithWhereUniqueWithoutSuperAdminInput | SuperAdminAuditLogUpsertWithWhereUniqueWithoutSuperAdminInput[]
    createMany?: SuperAdminAuditLogCreateManySuperAdminInputEnvelope
    set?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    disconnect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    delete?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    update?: SuperAdminAuditLogUpdateWithWhereUniqueWithoutSuperAdminInput | SuperAdminAuditLogUpdateWithWhereUniqueWithoutSuperAdminInput[]
    updateMany?: SuperAdminAuditLogUpdateManyWithWhereWithoutSuperAdminInput | SuperAdminAuditLogUpdateManyWithWhereWithoutSuperAdminInput[]
    deleteMany?: SuperAdminAuditLogScalarWhereInput | SuperAdminAuditLogScalarWhereInput[]
  }

  export type SuperAdminAuditLogUncheckedUpdateManyWithoutSuperAdminNestedInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput> | SuperAdminAuditLogCreateWithoutSuperAdminInput[] | SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput | SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput[]
    upsert?: SuperAdminAuditLogUpsertWithWhereUniqueWithoutSuperAdminInput | SuperAdminAuditLogUpsertWithWhereUniqueWithoutSuperAdminInput[]
    createMany?: SuperAdminAuditLogCreateManySuperAdminInputEnvelope
    set?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    disconnect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    delete?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    update?: SuperAdminAuditLogUpdateWithWhereUniqueWithoutSuperAdminInput | SuperAdminAuditLogUpdateWithWhereUniqueWithoutSuperAdminInput[]
    updateMany?: SuperAdminAuditLogUpdateManyWithWhereWithoutSuperAdminInput | SuperAdminAuditLogUpdateManyWithWhereWithoutSuperAdminInput[]
    deleteMany?: SuperAdminAuditLogScalarWhereInput | SuperAdminAuditLogScalarWhereInput[]
  }

  export type SuperAdminAuditLogCreateNestedManyWithoutCompanyInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutCompanyInput, SuperAdminAuditLogUncheckedCreateWithoutCompanyInput> | SuperAdminAuditLogCreateWithoutCompanyInput[] | SuperAdminAuditLogUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutCompanyInput | SuperAdminAuditLogCreateOrConnectWithoutCompanyInput[]
    createMany?: SuperAdminAuditLogCreateManyCompanyInputEnvelope
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
  }

  export type CompanyAdminIdentityCreateNestedManyWithoutCompanyInput = {
    create?: XOR<CompanyAdminIdentityCreateWithoutCompanyInput, CompanyAdminIdentityUncheckedCreateWithoutCompanyInput> | CompanyAdminIdentityCreateWithoutCompanyInput[] | CompanyAdminIdentityUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: CompanyAdminIdentityCreateOrConnectWithoutCompanyInput | CompanyAdminIdentityCreateOrConnectWithoutCompanyInput[]
    createMany?: CompanyAdminIdentityCreateManyCompanyInputEnvelope
    connect?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
  }

  export type SuperAdminAuditLogUncheckedCreateNestedManyWithoutCompanyInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutCompanyInput, SuperAdminAuditLogUncheckedCreateWithoutCompanyInput> | SuperAdminAuditLogCreateWithoutCompanyInput[] | SuperAdminAuditLogUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutCompanyInput | SuperAdminAuditLogCreateOrConnectWithoutCompanyInput[]
    createMany?: SuperAdminAuditLogCreateManyCompanyInputEnvelope
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
  }

  export type CompanyAdminIdentityUncheckedCreateNestedManyWithoutCompanyInput = {
    create?: XOR<CompanyAdminIdentityCreateWithoutCompanyInput, CompanyAdminIdentityUncheckedCreateWithoutCompanyInput> | CompanyAdminIdentityCreateWithoutCompanyInput[] | CompanyAdminIdentityUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: CompanyAdminIdentityCreateOrConnectWithoutCompanyInput | CompanyAdminIdentityCreateOrConnectWithoutCompanyInput[]
    createMany?: CompanyAdminIdentityCreateManyCompanyInputEnvelope
    connect?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
  }

  export type NullableStringFieldUpdateOperationsInput = {
    set?: string | null
  }

  export type EnumCompanyStatusFieldUpdateOperationsInput = {
    set?: $Enums.CompanyStatus
  }

  export type IntFieldUpdateOperationsInput = {
    set?: number
    increment?: number
    decrement?: number
    multiply?: number
    divide?: number
  }

  export type SuperAdminAuditLogUpdateManyWithoutCompanyNestedInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutCompanyInput, SuperAdminAuditLogUncheckedCreateWithoutCompanyInput> | SuperAdminAuditLogCreateWithoutCompanyInput[] | SuperAdminAuditLogUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutCompanyInput | SuperAdminAuditLogCreateOrConnectWithoutCompanyInput[]
    upsert?: SuperAdminAuditLogUpsertWithWhereUniqueWithoutCompanyInput | SuperAdminAuditLogUpsertWithWhereUniqueWithoutCompanyInput[]
    createMany?: SuperAdminAuditLogCreateManyCompanyInputEnvelope
    set?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    disconnect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    delete?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    update?: SuperAdminAuditLogUpdateWithWhereUniqueWithoutCompanyInput | SuperAdminAuditLogUpdateWithWhereUniqueWithoutCompanyInput[]
    updateMany?: SuperAdminAuditLogUpdateManyWithWhereWithoutCompanyInput | SuperAdminAuditLogUpdateManyWithWhereWithoutCompanyInput[]
    deleteMany?: SuperAdminAuditLogScalarWhereInput | SuperAdminAuditLogScalarWhereInput[]
  }

  export type CompanyAdminIdentityUpdateManyWithoutCompanyNestedInput = {
    create?: XOR<CompanyAdminIdentityCreateWithoutCompanyInput, CompanyAdminIdentityUncheckedCreateWithoutCompanyInput> | CompanyAdminIdentityCreateWithoutCompanyInput[] | CompanyAdminIdentityUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: CompanyAdminIdentityCreateOrConnectWithoutCompanyInput | CompanyAdminIdentityCreateOrConnectWithoutCompanyInput[]
    upsert?: CompanyAdminIdentityUpsertWithWhereUniqueWithoutCompanyInput | CompanyAdminIdentityUpsertWithWhereUniqueWithoutCompanyInput[]
    createMany?: CompanyAdminIdentityCreateManyCompanyInputEnvelope
    set?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    disconnect?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    delete?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    connect?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    update?: CompanyAdminIdentityUpdateWithWhereUniqueWithoutCompanyInput | CompanyAdminIdentityUpdateWithWhereUniqueWithoutCompanyInput[]
    updateMany?: CompanyAdminIdentityUpdateManyWithWhereWithoutCompanyInput | CompanyAdminIdentityUpdateManyWithWhereWithoutCompanyInput[]
    deleteMany?: CompanyAdminIdentityScalarWhereInput | CompanyAdminIdentityScalarWhereInput[]
  }

  export type SuperAdminAuditLogUncheckedUpdateManyWithoutCompanyNestedInput = {
    create?: XOR<SuperAdminAuditLogCreateWithoutCompanyInput, SuperAdminAuditLogUncheckedCreateWithoutCompanyInput> | SuperAdminAuditLogCreateWithoutCompanyInput[] | SuperAdminAuditLogUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: SuperAdminAuditLogCreateOrConnectWithoutCompanyInput | SuperAdminAuditLogCreateOrConnectWithoutCompanyInput[]
    upsert?: SuperAdminAuditLogUpsertWithWhereUniqueWithoutCompanyInput | SuperAdminAuditLogUpsertWithWhereUniqueWithoutCompanyInput[]
    createMany?: SuperAdminAuditLogCreateManyCompanyInputEnvelope
    set?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    disconnect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    delete?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    connect?: SuperAdminAuditLogWhereUniqueInput | SuperAdminAuditLogWhereUniqueInput[]
    update?: SuperAdminAuditLogUpdateWithWhereUniqueWithoutCompanyInput | SuperAdminAuditLogUpdateWithWhereUniqueWithoutCompanyInput[]
    updateMany?: SuperAdminAuditLogUpdateManyWithWhereWithoutCompanyInput | SuperAdminAuditLogUpdateManyWithWhereWithoutCompanyInput[]
    deleteMany?: SuperAdminAuditLogScalarWhereInput | SuperAdminAuditLogScalarWhereInput[]
  }

  export type CompanyAdminIdentityUncheckedUpdateManyWithoutCompanyNestedInput = {
    create?: XOR<CompanyAdminIdentityCreateWithoutCompanyInput, CompanyAdminIdentityUncheckedCreateWithoutCompanyInput> | CompanyAdminIdentityCreateWithoutCompanyInput[] | CompanyAdminIdentityUncheckedCreateWithoutCompanyInput[]
    connectOrCreate?: CompanyAdminIdentityCreateOrConnectWithoutCompanyInput | CompanyAdminIdentityCreateOrConnectWithoutCompanyInput[]
    upsert?: CompanyAdminIdentityUpsertWithWhereUniqueWithoutCompanyInput | CompanyAdminIdentityUpsertWithWhereUniqueWithoutCompanyInput[]
    createMany?: CompanyAdminIdentityCreateManyCompanyInputEnvelope
    set?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    disconnect?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    delete?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    connect?: CompanyAdminIdentityWhereUniqueInput | CompanyAdminIdentityWhereUniqueInput[]
    update?: CompanyAdminIdentityUpdateWithWhereUniqueWithoutCompanyInput | CompanyAdminIdentityUpdateWithWhereUniqueWithoutCompanyInput[]
    updateMany?: CompanyAdminIdentityUpdateManyWithWhereWithoutCompanyInput | CompanyAdminIdentityUpdateManyWithWhereWithoutCompanyInput[]
    deleteMany?: CompanyAdminIdentityScalarWhereInput | CompanyAdminIdentityScalarWhereInput[]
  }

  export type CompanyCreateNestedOneWithoutAdminAccountsInput = {
    create?: XOR<CompanyCreateWithoutAdminAccountsInput, CompanyUncheckedCreateWithoutAdminAccountsInput>
    connectOrCreate?: CompanyCreateOrConnectWithoutAdminAccountsInput
    connect?: CompanyWhereUniqueInput
  }

  export type CompanyUpdateOneRequiredWithoutAdminAccountsNestedInput = {
    create?: XOR<CompanyCreateWithoutAdminAccountsInput, CompanyUncheckedCreateWithoutAdminAccountsInput>
    connectOrCreate?: CompanyCreateOrConnectWithoutAdminAccountsInput
    upsert?: CompanyUpsertWithoutAdminAccountsInput
    connect?: CompanyWhereUniqueInput
    update?: XOR<XOR<CompanyUpdateToOneWithWhereWithoutAdminAccountsInput, CompanyUpdateWithoutAdminAccountsInput>, CompanyUncheckedUpdateWithoutAdminAccountsInput>
  }

  export type SuperAdminCreateNestedOneWithoutAuditLogsInput = {
    create?: XOR<SuperAdminCreateWithoutAuditLogsInput, SuperAdminUncheckedCreateWithoutAuditLogsInput>
    connectOrCreate?: SuperAdminCreateOrConnectWithoutAuditLogsInput
    connect?: SuperAdminWhereUniqueInput
  }

  export type CompanyCreateNestedOneWithoutAuditLogsInput = {
    create?: XOR<CompanyCreateWithoutAuditLogsInput, CompanyUncheckedCreateWithoutAuditLogsInput>
    connectOrCreate?: CompanyCreateOrConnectWithoutAuditLogsInput
    connect?: CompanyWhereUniqueInput
  }

  export type SuperAdminUpdateOneRequiredWithoutAuditLogsNestedInput = {
    create?: XOR<SuperAdminCreateWithoutAuditLogsInput, SuperAdminUncheckedCreateWithoutAuditLogsInput>
    connectOrCreate?: SuperAdminCreateOrConnectWithoutAuditLogsInput
    upsert?: SuperAdminUpsertWithoutAuditLogsInput
    connect?: SuperAdminWhereUniqueInput
    update?: XOR<XOR<SuperAdminUpdateToOneWithWhereWithoutAuditLogsInput, SuperAdminUpdateWithoutAuditLogsInput>, SuperAdminUncheckedUpdateWithoutAuditLogsInput>
  }

  export type CompanyUpdateOneWithoutAuditLogsNestedInput = {
    create?: XOR<CompanyCreateWithoutAuditLogsInput, CompanyUncheckedCreateWithoutAuditLogsInput>
    connectOrCreate?: CompanyCreateOrConnectWithoutAuditLogsInput
    upsert?: CompanyUpsertWithoutAuditLogsInput
    disconnect?: CompanyWhereInput | boolean
    delete?: CompanyWhereInput | boolean
    connect?: CompanyWhereUniqueInput
    update?: XOR<XOR<CompanyUpdateToOneWithWhereWithoutAuditLogsInput, CompanyUpdateWithoutAuditLogsInput>, CompanyUncheckedUpdateWithoutAuditLogsInput>
  }

  export type NestedStringFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringFilter<$PrismaModel> | string
  }

  export type NestedBoolFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolFilter<$PrismaModel> | boolean
  }

  export type NestedDateTimeFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeFilter<$PrismaModel> | Date | string
  }

  export type NestedStringWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel>
    in?: string[] | ListStringFieldRefInput<$PrismaModel>
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel>
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringWithAggregatesFilter<$PrismaModel> | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedStringFilter<$PrismaModel>
    _max?: NestedStringFilter<$PrismaModel>
  }

  export type NestedIntFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntFilter<$PrismaModel> | number
  }

  export type NestedBoolWithAggregatesFilter<$PrismaModel = never> = {
    equals?: boolean | BooleanFieldRefInput<$PrismaModel>
    not?: NestedBoolWithAggregatesFilter<$PrismaModel> | boolean
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedBoolFilter<$PrismaModel>
    _max?: NestedBoolFilter<$PrismaModel>
  }

  export type NestedDateTimeWithAggregatesFilter<$PrismaModel = never> = {
    equals?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    in?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    notIn?: Date[] | string[] | ListDateTimeFieldRefInput<$PrismaModel>
    lt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    lte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gt?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    gte?: Date | string | DateTimeFieldRefInput<$PrismaModel>
    not?: NestedDateTimeWithAggregatesFilter<$PrismaModel> | Date | string
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedDateTimeFilter<$PrismaModel>
    _max?: NestedDateTimeFilter<$PrismaModel>
  }

  export type NestedStringNullableFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringNullableFilter<$PrismaModel> | string | null
  }

  export type NestedEnumCompanyStatusFilter<$PrismaModel = never> = {
    equals?: $Enums.CompanyStatus | EnumCompanyStatusFieldRefInput<$PrismaModel>
    in?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumCompanyStatusFilter<$PrismaModel> | $Enums.CompanyStatus
  }

  export type NestedStringNullableWithAggregatesFilter<$PrismaModel = never> = {
    equals?: string | StringFieldRefInput<$PrismaModel> | null
    in?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    notIn?: string[] | ListStringFieldRefInput<$PrismaModel> | null
    lt?: string | StringFieldRefInput<$PrismaModel>
    lte?: string | StringFieldRefInput<$PrismaModel>
    gt?: string | StringFieldRefInput<$PrismaModel>
    gte?: string | StringFieldRefInput<$PrismaModel>
    contains?: string | StringFieldRefInput<$PrismaModel>
    startsWith?: string | StringFieldRefInput<$PrismaModel>
    endsWith?: string | StringFieldRefInput<$PrismaModel>
    not?: NestedStringNullableWithAggregatesFilter<$PrismaModel> | string | null
    _count?: NestedIntNullableFilter<$PrismaModel>
    _min?: NestedStringNullableFilter<$PrismaModel>
    _max?: NestedStringNullableFilter<$PrismaModel>
  }

  export type NestedIntNullableFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel> | null
    in?: number[] | ListIntFieldRefInput<$PrismaModel> | null
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel> | null
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntNullableFilter<$PrismaModel> | number | null
  }

  export type NestedEnumCompanyStatusWithAggregatesFilter<$PrismaModel = never> = {
    equals?: $Enums.CompanyStatus | EnumCompanyStatusFieldRefInput<$PrismaModel>
    in?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    notIn?: $Enums.CompanyStatus[] | ListEnumCompanyStatusFieldRefInput<$PrismaModel>
    not?: NestedEnumCompanyStatusWithAggregatesFilter<$PrismaModel> | $Enums.CompanyStatus
    _count?: NestedIntFilter<$PrismaModel>
    _min?: NestedEnumCompanyStatusFilter<$PrismaModel>
    _max?: NestedEnumCompanyStatusFilter<$PrismaModel>
  }

  export type NestedIntWithAggregatesFilter<$PrismaModel = never> = {
    equals?: number | IntFieldRefInput<$PrismaModel>
    in?: number[] | ListIntFieldRefInput<$PrismaModel>
    notIn?: number[] | ListIntFieldRefInput<$PrismaModel>
    lt?: number | IntFieldRefInput<$PrismaModel>
    lte?: number | IntFieldRefInput<$PrismaModel>
    gt?: number | IntFieldRefInput<$PrismaModel>
    gte?: number | IntFieldRefInput<$PrismaModel>
    not?: NestedIntWithAggregatesFilter<$PrismaModel> | number
    _count?: NestedIntFilter<$PrismaModel>
    _avg?: NestedFloatFilter<$PrismaModel>
    _sum?: NestedIntFilter<$PrismaModel>
    _min?: NestedIntFilter<$PrismaModel>
    _max?: NestedIntFilter<$PrismaModel>
  }

  export type NestedFloatFilter<$PrismaModel = never> = {
    equals?: number | FloatFieldRefInput<$PrismaModel>
    in?: number[] | ListFloatFieldRefInput<$PrismaModel>
    notIn?: number[] | ListFloatFieldRefInput<$PrismaModel>
    lt?: number | FloatFieldRefInput<$PrismaModel>
    lte?: number | FloatFieldRefInput<$PrismaModel>
    gt?: number | FloatFieldRefInput<$PrismaModel>
    gte?: number | FloatFieldRefInput<$PrismaModel>
    not?: NestedFloatFilter<$PrismaModel> | number
  }
  export type NestedJsonNullableFilter<$PrismaModel = never> =
    | PatchUndefined<
        Either<Required<NestedJsonNullableFilterBase<$PrismaModel>>, Exclude<keyof Required<NestedJsonNullableFilterBase<$PrismaModel>>, 'path'>>,
        Required<NestedJsonNullableFilterBase<$PrismaModel>>
      >
    | OptionalFlat<Omit<Required<NestedJsonNullableFilterBase<$PrismaModel>>, 'path'>>

  export type NestedJsonNullableFilterBase<$PrismaModel = never> = {
    equals?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | JsonNullValueFilter
    path?: string[]
    mode?: QueryMode | EnumQueryModeFieldRefInput<$PrismaModel>
    string_contains?: string | StringFieldRefInput<$PrismaModel>
    string_starts_with?: string | StringFieldRefInput<$PrismaModel>
    string_ends_with?: string | StringFieldRefInput<$PrismaModel>
    array_starts_with?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    array_ends_with?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    array_contains?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | null
    lt?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    lte?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    gt?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    gte?: InputJsonValue | JsonFieldRefInput<$PrismaModel>
    not?: InputJsonValue | JsonFieldRefInput<$PrismaModel> | JsonNullValueFilter
  }

  export type SuperAdminAuditLogCreateWithoutSuperAdminInput = {
    id?: string
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
    company?: CompanyCreateNestedOneWithoutAuditLogsInput
  }

  export type SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput = {
    id?: string
    companyId?: string | null
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
  }

  export type SuperAdminAuditLogCreateOrConnectWithoutSuperAdminInput = {
    where: SuperAdminAuditLogWhereUniqueInput
    create: XOR<SuperAdminAuditLogCreateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput>
  }

  export type SuperAdminAuditLogCreateManySuperAdminInputEnvelope = {
    data: SuperAdminAuditLogCreateManySuperAdminInput | SuperAdminAuditLogCreateManySuperAdminInput[]
    skipDuplicates?: boolean
  }

  export type SuperAdminAuditLogUpsertWithWhereUniqueWithoutSuperAdminInput = {
    where: SuperAdminAuditLogWhereUniqueInput
    update: XOR<SuperAdminAuditLogUpdateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedUpdateWithoutSuperAdminInput>
    create: XOR<SuperAdminAuditLogCreateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedCreateWithoutSuperAdminInput>
  }

  export type SuperAdminAuditLogUpdateWithWhereUniqueWithoutSuperAdminInput = {
    where: SuperAdminAuditLogWhereUniqueInput
    data: XOR<SuperAdminAuditLogUpdateWithoutSuperAdminInput, SuperAdminAuditLogUncheckedUpdateWithoutSuperAdminInput>
  }

  export type SuperAdminAuditLogUpdateManyWithWhereWithoutSuperAdminInput = {
    where: SuperAdminAuditLogScalarWhereInput
    data: XOR<SuperAdminAuditLogUpdateManyMutationInput, SuperAdminAuditLogUncheckedUpdateManyWithoutSuperAdminInput>
  }

  export type SuperAdminAuditLogScalarWhereInput = {
    AND?: SuperAdminAuditLogScalarWhereInput | SuperAdminAuditLogScalarWhereInput[]
    OR?: SuperAdminAuditLogScalarWhereInput[]
    NOT?: SuperAdminAuditLogScalarWhereInput | SuperAdminAuditLogScalarWhereInput[]
    id?: StringFilter<"SuperAdminAuditLog"> | string
    superAdminId?: StringFilter<"SuperAdminAuditLog"> | string
    companyId?: StringNullableFilter<"SuperAdminAuditLog"> | string | null
    action?: StringFilter<"SuperAdminAuditLog"> | string
    metadata?: JsonNullableFilter<"SuperAdminAuditLog">
    createdAt?: DateTimeFilter<"SuperAdminAuditLog"> | Date | string
  }

  export type SuperAdminAuditLogCreateWithoutCompanyInput = {
    id?: string
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
    superAdmin: SuperAdminCreateNestedOneWithoutAuditLogsInput
  }

  export type SuperAdminAuditLogUncheckedCreateWithoutCompanyInput = {
    id?: string
    superAdminId: string
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
  }

  export type SuperAdminAuditLogCreateOrConnectWithoutCompanyInput = {
    where: SuperAdminAuditLogWhereUniqueInput
    create: XOR<SuperAdminAuditLogCreateWithoutCompanyInput, SuperAdminAuditLogUncheckedCreateWithoutCompanyInput>
  }

  export type SuperAdminAuditLogCreateManyCompanyInputEnvelope = {
    data: SuperAdminAuditLogCreateManyCompanyInput | SuperAdminAuditLogCreateManyCompanyInput[]
    skipDuplicates?: boolean
  }

  export type CompanyAdminIdentityCreateWithoutCompanyInput = {
    id?: string
    email: string
    createdAt?: Date | string
  }

  export type CompanyAdminIdentityUncheckedCreateWithoutCompanyInput = {
    id?: string
    email: string
    createdAt?: Date | string
  }

  export type CompanyAdminIdentityCreateOrConnectWithoutCompanyInput = {
    where: CompanyAdminIdentityWhereUniqueInput
    create: XOR<CompanyAdminIdentityCreateWithoutCompanyInput, CompanyAdminIdentityUncheckedCreateWithoutCompanyInput>
  }

  export type CompanyAdminIdentityCreateManyCompanyInputEnvelope = {
    data: CompanyAdminIdentityCreateManyCompanyInput | CompanyAdminIdentityCreateManyCompanyInput[]
    skipDuplicates?: boolean
  }

  export type SuperAdminAuditLogUpsertWithWhereUniqueWithoutCompanyInput = {
    where: SuperAdminAuditLogWhereUniqueInput
    update: XOR<SuperAdminAuditLogUpdateWithoutCompanyInput, SuperAdminAuditLogUncheckedUpdateWithoutCompanyInput>
    create: XOR<SuperAdminAuditLogCreateWithoutCompanyInput, SuperAdminAuditLogUncheckedCreateWithoutCompanyInput>
  }

  export type SuperAdminAuditLogUpdateWithWhereUniqueWithoutCompanyInput = {
    where: SuperAdminAuditLogWhereUniqueInput
    data: XOR<SuperAdminAuditLogUpdateWithoutCompanyInput, SuperAdminAuditLogUncheckedUpdateWithoutCompanyInput>
  }

  export type SuperAdminAuditLogUpdateManyWithWhereWithoutCompanyInput = {
    where: SuperAdminAuditLogScalarWhereInput
    data: XOR<SuperAdminAuditLogUpdateManyMutationInput, SuperAdminAuditLogUncheckedUpdateManyWithoutCompanyInput>
  }

  export type CompanyAdminIdentityUpsertWithWhereUniqueWithoutCompanyInput = {
    where: CompanyAdminIdentityWhereUniqueInput
    update: XOR<CompanyAdminIdentityUpdateWithoutCompanyInput, CompanyAdminIdentityUncheckedUpdateWithoutCompanyInput>
    create: XOR<CompanyAdminIdentityCreateWithoutCompanyInput, CompanyAdminIdentityUncheckedCreateWithoutCompanyInput>
  }

  export type CompanyAdminIdentityUpdateWithWhereUniqueWithoutCompanyInput = {
    where: CompanyAdminIdentityWhereUniqueInput
    data: XOR<CompanyAdminIdentityUpdateWithoutCompanyInput, CompanyAdminIdentityUncheckedUpdateWithoutCompanyInput>
  }

  export type CompanyAdminIdentityUpdateManyWithWhereWithoutCompanyInput = {
    where: CompanyAdminIdentityScalarWhereInput
    data: XOR<CompanyAdminIdentityUpdateManyMutationInput, CompanyAdminIdentityUncheckedUpdateManyWithoutCompanyInput>
  }

  export type CompanyAdminIdentityScalarWhereInput = {
    AND?: CompanyAdminIdentityScalarWhereInput | CompanyAdminIdentityScalarWhereInput[]
    OR?: CompanyAdminIdentityScalarWhereInput[]
    NOT?: CompanyAdminIdentityScalarWhereInput | CompanyAdminIdentityScalarWhereInput[]
    id?: StringFilter<"CompanyAdminIdentity"> | string
    companyId?: StringFilter<"CompanyAdminIdentity"> | string
    email?: StringFilter<"CompanyAdminIdentity"> | string
    createdAt?: DateTimeFilter<"CompanyAdminIdentity"> | Date | string
  }

  export type CompanyCreateWithoutAdminAccountsInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
    auditLogs?: SuperAdminAuditLogCreateNestedManyWithoutCompanyInput
  }

  export type CompanyUncheckedCreateWithoutAdminAccountsInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
    auditLogs?: SuperAdminAuditLogUncheckedCreateNestedManyWithoutCompanyInput
  }

  export type CompanyCreateOrConnectWithoutAdminAccountsInput = {
    where: CompanyWhereUniqueInput
    create: XOR<CompanyCreateWithoutAdminAccountsInput, CompanyUncheckedCreateWithoutAdminAccountsInput>
  }

  export type CompanyUpsertWithoutAdminAccountsInput = {
    update: XOR<CompanyUpdateWithoutAdminAccountsInput, CompanyUncheckedUpdateWithoutAdminAccountsInput>
    create: XOR<CompanyCreateWithoutAdminAccountsInput, CompanyUncheckedCreateWithoutAdminAccountsInput>
    where?: CompanyWhereInput
  }

  export type CompanyUpdateToOneWithWhereWithoutAdminAccountsInput = {
    where?: CompanyWhereInput
    data: XOR<CompanyUpdateWithoutAdminAccountsInput, CompanyUncheckedUpdateWithoutAdminAccountsInput>
  }

  export type CompanyUpdateWithoutAdminAccountsInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    auditLogs?: SuperAdminAuditLogUpdateManyWithoutCompanyNestedInput
  }

  export type CompanyUncheckedUpdateWithoutAdminAccountsInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    auditLogs?: SuperAdminAuditLogUncheckedUpdateManyWithoutCompanyNestedInput
  }

  export type SuperAdminCreateWithoutAuditLogsInput = {
    id?: string
    email: string
    passwordHash: string
    name: string
    isActive?: boolean
    createdAt?: Date | string
    updatedAt?: Date | string
  }

  export type SuperAdminUncheckedCreateWithoutAuditLogsInput = {
    id?: string
    email: string
    passwordHash: string
    name: string
    isActive?: boolean
    createdAt?: Date | string
    updatedAt?: Date | string
  }

  export type SuperAdminCreateOrConnectWithoutAuditLogsInput = {
    where: SuperAdminWhereUniqueInput
    create: XOR<SuperAdminCreateWithoutAuditLogsInput, SuperAdminUncheckedCreateWithoutAuditLogsInput>
  }

  export type CompanyCreateWithoutAuditLogsInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
    adminAccounts?: CompanyAdminIdentityCreateNestedManyWithoutCompanyInput
  }

  export type CompanyUncheckedCreateWithoutAuditLogsInput = {
    id?: string
    name: string
    slug: string
    logoUrl?: string | null
    status?: $Enums.CompanyStatus
    dbName: string
    databaseUrl: string
    primaryAdminEmail: string
    plan?: string
    maxAdmins?: number
    maxJobs?: number
    createdAt?: Date | string
    updatedAt?: Date | string
    adminAccounts?: CompanyAdminIdentityUncheckedCreateNestedManyWithoutCompanyInput
  }

  export type CompanyCreateOrConnectWithoutAuditLogsInput = {
    where: CompanyWhereUniqueInput
    create: XOR<CompanyCreateWithoutAuditLogsInput, CompanyUncheckedCreateWithoutAuditLogsInput>
  }

  export type SuperAdminUpsertWithoutAuditLogsInput = {
    update: XOR<SuperAdminUpdateWithoutAuditLogsInput, SuperAdminUncheckedUpdateWithoutAuditLogsInput>
    create: XOR<SuperAdminCreateWithoutAuditLogsInput, SuperAdminUncheckedCreateWithoutAuditLogsInput>
    where?: SuperAdminWhereInput
  }

  export type SuperAdminUpdateToOneWithWhereWithoutAuditLogsInput = {
    where?: SuperAdminWhereInput
    data: XOR<SuperAdminUpdateWithoutAuditLogsInput, SuperAdminUncheckedUpdateWithoutAuditLogsInput>
  }

  export type SuperAdminUpdateWithoutAuditLogsInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    passwordHash?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    isActive?: BoolFieldUpdateOperationsInput | boolean
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminUncheckedUpdateWithoutAuditLogsInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    passwordHash?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    isActive?: BoolFieldUpdateOperationsInput | boolean
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyUpsertWithoutAuditLogsInput = {
    update: XOR<CompanyUpdateWithoutAuditLogsInput, CompanyUncheckedUpdateWithoutAuditLogsInput>
    create: XOR<CompanyCreateWithoutAuditLogsInput, CompanyUncheckedCreateWithoutAuditLogsInput>
    where?: CompanyWhereInput
  }

  export type CompanyUpdateToOneWithWhereWithoutAuditLogsInput = {
    where?: CompanyWhereInput
    data: XOR<CompanyUpdateWithoutAuditLogsInput, CompanyUncheckedUpdateWithoutAuditLogsInput>
  }

  export type CompanyUpdateWithoutAuditLogsInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    adminAccounts?: CompanyAdminIdentityUpdateManyWithoutCompanyNestedInput
  }

  export type CompanyUncheckedUpdateWithoutAuditLogsInput = {
    id?: StringFieldUpdateOperationsInput | string
    name?: StringFieldUpdateOperationsInput | string
    slug?: StringFieldUpdateOperationsInput | string
    logoUrl?: NullableStringFieldUpdateOperationsInput | string | null
    status?: EnumCompanyStatusFieldUpdateOperationsInput | $Enums.CompanyStatus
    dbName?: StringFieldUpdateOperationsInput | string
    databaseUrl?: StringFieldUpdateOperationsInput | string
    primaryAdminEmail?: StringFieldUpdateOperationsInput | string
    plan?: StringFieldUpdateOperationsInput | string
    maxAdmins?: IntFieldUpdateOperationsInput | number
    maxJobs?: IntFieldUpdateOperationsInput | number
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    updatedAt?: DateTimeFieldUpdateOperationsInput | Date | string
    adminAccounts?: CompanyAdminIdentityUncheckedUpdateManyWithoutCompanyNestedInput
  }

  export type SuperAdminAuditLogCreateManySuperAdminInput = {
    id?: string
    companyId?: string | null
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
  }

  export type SuperAdminAuditLogUpdateWithoutSuperAdminInput = {
    id?: StringFieldUpdateOperationsInput | string
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    company?: CompanyUpdateOneWithoutAuditLogsNestedInput
  }

  export type SuperAdminAuditLogUncheckedUpdateWithoutSuperAdminInput = {
    id?: StringFieldUpdateOperationsInput | string
    companyId?: NullableStringFieldUpdateOperationsInput | string | null
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminAuditLogUncheckedUpdateManyWithoutSuperAdminInput = {
    id?: StringFieldUpdateOperationsInput | string
    companyId?: NullableStringFieldUpdateOperationsInput | string | null
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminAuditLogCreateManyCompanyInput = {
    id?: string
    superAdminId: string
    action: string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: Date | string
  }

  export type CompanyAdminIdentityCreateManyCompanyInput = {
    id?: string
    email: string
    createdAt?: Date | string
  }

  export type SuperAdminAuditLogUpdateWithoutCompanyInput = {
    id?: StringFieldUpdateOperationsInput | string
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
    superAdmin?: SuperAdminUpdateOneRequiredWithoutAuditLogsNestedInput
  }

  export type SuperAdminAuditLogUncheckedUpdateWithoutCompanyInput = {
    id?: StringFieldUpdateOperationsInput | string
    superAdminId?: StringFieldUpdateOperationsInput | string
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type SuperAdminAuditLogUncheckedUpdateManyWithoutCompanyInput = {
    id?: StringFieldUpdateOperationsInput | string
    superAdminId?: StringFieldUpdateOperationsInput | string
    action?: StringFieldUpdateOperationsInput | string
    metadata?: NullableJsonNullValueInput | InputJsonValue
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyAdminIdentityUpdateWithoutCompanyInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyAdminIdentityUncheckedUpdateWithoutCompanyInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }

  export type CompanyAdminIdentityUncheckedUpdateManyWithoutCompanyInput = {
    id?: StringFieldUpdateOperationsInput | string
    email?: StringFieldUpdateOperationsInput | string
    createdAt?: DateTimeFieldUpdateOperationsInput | Date | string
  }



  /**
   * Batch Payload for updateMany & deleteMany & createMany
   */

  export type BatchPayload = {
    count: number
  }

  /**
   * DMMF
   */
  export const dmmf: runtime.BaseDMMF
}