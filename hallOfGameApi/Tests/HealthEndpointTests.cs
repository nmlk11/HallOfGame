using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace hallOfGameApi.Tests;

[Collection(PostgresDatabaseCollection.CollectionName)]
public class HealthEndpointTests(PostgresDatabaseFixture fixture)
{
    [Fact]
    public async Task HealthEndpoints_ReturnHealthy_WhenDatabaseIsReachable()
    {
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Testing");
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ConnectionStrings:DefaultConnection"] = fixture.ConnectionString,
                        ["Database:AutoMigrate"] = "true"
                    });
                });
            });

        using var client = factory.CreateClient();

        var liveResponse = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, liveResponse.StatusCode);
        Assert.Equal("Healthy", await liveResponse.Content.ReadAsStringAsync());

        var readyResponse = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, readyResponse.StatusCode);
        Assert.Equal("Healthy", await readyResponse.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task LiveEndpoint_RemainsHealthy_WhileReadyEndpointReturnsServiceUnavailable_WhenDatabaseIsUnreachable()
    {
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Testing");
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ConnectionStrings:DefaultConnection"] = "Host=127.0.0.1;Port=1;Database=unreachable;Username=postgres;Password=postgres;Timeout=1",
                        ["Database:AutoMigrate"] = "false"
                    });
                });
            });

        using var client = factory.CreateClient();

        var liveResponse = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, liveResponse.StatusCode);
        Assert.Equal("Healthy", await liveResponse.Content.ReadAsStringAsync());

        var readyResponse = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, readyResponse.StatusCode);
        Assert.Equal("Unhealthy", await readyResponse.Content.ReadAsStringAsync());
    }
}
