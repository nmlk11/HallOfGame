using System.ComponentModel.DataAnnotations;

namespace hallOfGameApi.Dtos;

public record CompanySummaryDto(
    int Id,
    string Name,
    bool IsStudio,
    bool IsPublisher,
    string? Country);

public record CompanyDto(
    int Id,
    string Name,
    bool IsStudio,
    bool IsPublisher,
    string? Country,
    int GameCount);

public record SaveCompanyDto(
    [Required(ErrorMessage = "Der Firmenname ist erforderlich.")]
    [MaxLength(150)]
    string Name,
    bool IsStudio,
    bool IsPublisher,
    [MaxLength(100)]
    string? Country);
